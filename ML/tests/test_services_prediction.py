from types import SimpleNamespace

import pandas as pd
import pytest

import tensorforce_ml.services.prediction as prediction_module
from tensorforce_ml.models import Prediction
from tensorforce_ml.services.prediction import (
    PredictionService,
    _symbol_from_payload,
    create_app,
    serve,
)


class FakeModel:
    def __init__(self, prediction=None, signals=None):
        self.prediction = prediction or Prediction(0.8, 1)
        self.signals = signals if signals is not None else [1, -1]

    def predict_frame(self, features, threshold=0.5):
        return self.prediction

    def predict_signals(self, features):
        import numpy as np

        return np.asarray(self.signals)


def _features():
    index = pd.date_range("2024-01-01", periods=2, freq="D")
    return pd.DataFrame({"Close": [1.0, 2.0]}, index=index)


def test_prediction_service_loads_models_once(monkeypatch):
    loaded = []
    monkeypatch.setattr(
        prediction_module,
        "PriceDirectionModel",
        SimpleNamespace(
            load=lambda models_dir, symbol: loaded.append(symbol) or FakeModel()
        ),
    )
    monkeypatch.setattr(prediction_module, "feature_frame", lambda symbol: _features())
    service = PredictionService("/tmp/models")
    first = service.predict("SPY")
    second = service.predict("spy")
    assert first.probability == 0.8
    assert second.signal == 1
    assert loaded == ["SPY"]
    assert service.model(" spy ") is service.model("SPY")


def test_prediction_service_signals_dataframe(monkeypatch):
    monkeypatch.setattr(
        prediction_module,
        "PriceDirectionModel",
        SimpleNamespace(load=lambda models_dir, symbol: FakeModel(signals=[1, -1])),
    )
    monkeypatch.setattr(prediction_module, "feature_frame", lambda symbol: _features())
    signals = PredictionService().signals("SPY")
    assert signals["Signal"].tolist() == [1, -1]
    assert signals.index.tolist() == ["2024-01-01", "2024-01-02"]


def test_symbol_from_payload_defaults():
    assert _symbol_from_payload({"symbol": " aapl "}, "SPY") == "aapl"
    assert _symbol_from_payload({"stock_symbol": "MSFT"}, "SPY") == "MSFT"
    assert _symbol_from_payload({}, "SPY") == "SPY"


def test_create_app_routes(monkeypatch):
    monkeypatch.setattr(
        prediction_module.PredictionService,
        "predict",
        lambda self, symbol, threshold=0.5: Prediction(0.75, 1),
    )
    monkeypatch.setattr(
        prediction_module.PredictionService,
        "signals",
        lambda self, symbol: pd.DataFrame(
            {"Signal": [1]}, index=pd.Index(["2024-01-01"])
        ),
    )
    app = create_app("/tmp/models")
    client = app.test_client()

    assert client.get("/health").get_json() == {"status": "ok"}
    response = client.post("/predict", json={"symbol": "aapl"})
    assert response.status_code == 200
    assert response.get_json() == {"prediction": 1, "probability": 0.75}

    fallback = client.post("/predict", json={})
    assert fallback.status_code == 200

    signals = client.get("/get_signals/SPY")
    assert signals.status_code == 200
    assert signals.get_json()["2024-01-01"]["Signal"] == 1

    missing_trade = client.post("/predict_and_trade", json={"symbol": "AAPL"})
    assert missing_trade.status_code == 404


def test_create_app_reports_errors(monkeypatch):
    def broken_predict(self, symbol, threshold=0.5):
        raise ValueError("bad symbol")

    monkeypatch.setattr(prediction_module.PredictionService, "predict", broken_predict)
    app = create_app("/tmp/models")
    client = app.test_client()
    response = client.post("/predict", json={"symbol": "AA$PL"})
    assert response.status_code == 400
    assert response.get_json() == {"error": "bad symbol"}

    monkeypatch.setattr(
        prediction_module.PredictionService,
        "predict",
        lambda self, symbol, threshold=0.5: (_ for _ in ()).throw(
            FileNotFoundError("model missing")
        ),
    )
    missing = client.post("/predict", json={"symbol": "AAPL"})
    assert missing.status_code == 404
    assert missing.get_json() == {"error": "Model not found"}


def test_create_app_predict_and_trade_route(monkeypatch):
    submitted = []
    monkeypatch.setattr(
        prediction_module.PredictionService,
        "predict",
        lambda self, symbol, threshold=0.5: Prediction(0.7, -1),
    )
    import tensorforce_ml.trading.alpaca as alpaca_module

    monkeypatch.setattr(
        alpaca_module,
        "submit_market_order",
        lambda symbol, side, qty=1, paper=True: submitted.append(
            (symbol, side, qty, paper)
        ),
    )
    app = create_app("/tmp/models", enable_trading=True)
    client = app.test_client()
    response = client.post("/predict_and_trade", json={"symbol": "AAPL", "qty": 3})
    assert response.status_code == 200
    assert response.get_json() == {"prediction": -1, "probability": 0.7}
    assert submitted == [("AAPL", "sell", 3, True)]

    invalid = client.post("/predict_and_trade", json={"symbol": "AAPL", "qty": 0})
    assert invalid.status_code == 400
    assert invalid.get_json() == {"error": "qty must be a positive integer"}
    invalid_text = client.post(
        "/predict_and_trade", json={"symbol": "AAPL", "qty": "x"}
    )
    assert invalid_text.status_code == 400


def test_prediction_service_serve_uses_env(monkeypatch):
    calls = []

    class FakeApp:
        def run(self, host, port):
            calls.append((host, port))

    monkeypatch.setattr(prediction_module, "create_app", lambda *a, **k: FakeApp())
    monkeypatch.setenv("PREDICT_HOST", "0.0.0.0")
    monkeypatch.setenv("PREDICT_PORT", "9999")
    serve("/tmp/models", enable_trading=True)
    assert calls == [("0.0.0.0", 9999)]
