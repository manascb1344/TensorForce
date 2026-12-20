"""Flask inference API for locally trained symbol direction models."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..config import env, models_dir as default_models_dir
from ..models import Prediction, PriceDirectionModel, feature_frame


class PredictionService:
    """Load symbol artifacts once and serve predictions/signals."""

    def __init__(self, models_dir: str | Path | None = None):
        self.models_dir = Path(models_dir) if models_dir else default_models_dir()
        self._models: dict[str, PriceDirectionModel] = {}

    def model(self, symbol: str) -> PriceDirectionModel:
        if symbol not in self._models:
            self._models[symbol] = PriceDirectionModel.load(self.models_dir, symbol)
        return self._models[symbol]

    def predict(self, symbol: str, threshold: float = 0.5) -> Prediction:
        features = feature_frame(symbol)
        return self.model(symbol).predict_frame(features, threshold)

    def signals(self, symbol: str) -> pd.DataFrame:
        features = feature_frame(symbol)
        signals = self.model(symbol).predict_signals(features)
        index = pd.Index(features.index.strftime("%Y-%m-%d"))
        return pd.DataFrame({"Signal": signals}, index=index)


def _symbol_from_payload(payload: dict, default: str) -> str:
    symbol = payload.get("symbol") or payload.get("stock_symbol") or default
    return str(symbol).strip() or default


def create_app(
    models_dir: str | Path | None = None,
    *,
    enable_trading: bool = False,
):
    """Build the Flask app with prediction, signal and optional trade routes."""
    from flask import Flask, jsonify, request

    app = Flask(__name__)
    service = PredictionService(models_dir)

    @app.get("/health")
    def health():
        return jsonify({"status": "ok"})

    @app.post("/predict")
    def predict():
        payload = request.get_json(silent=True) or {}
        symbol = _symbol_from_payload(payload, "INFY.NS")
        try:
            return jsonify(service.predict(symbol).as_dict())
        except Exception as error:  # noqa: BLE001 - API boundary
            return jsonify({"error": str(error)}), 500

    @app.get("/get_signals/<symbol>")
    def get_signals(symbol: str):
        try:
            signals = service.signals(symbol)
            return jsonify(signals.to_dict(orient="index"))
        except Exception as error:  # noqa: BLE001 - API boundary
            return jsonify({"error": str(error)}), 500

    if enable_trading:

        @app.post("/predict_and_trade")
        def predict_and_trade():
            from ..trading.alpaca import submit_market_order

            payload = request.get_json(silent=True) or {}
            symbol = _symbol_from_payload(payload, "AAPL")
            try:
                prediction = service.predict(symbol)
                side = "buy" if prediction.signal == 1 else "sell"
                submit_market_order(symbol, side, qty=int(payload.get("qty", 1)))
                return jsonify(prediction.as_dict())
            except Exception as error:  # noqa: BLE001 - API boundary
                return jsonify({"error": str(error)}), 500

    return app


def serve(
    models_dir: str | Path | None = None,
    *,
    enable_trading: bool = False,
) -> None:
    """Run the prediction service using PREDICT_HOST/PREDICT_PORT."""
    app = create_app(models_dir, enable_trading=enable_trading)
    app.run(
        host=env("PREDICT_HOST", "127.0.0.1"),
        port=int(env("PREDICT_PORT", "5001")),
    )
