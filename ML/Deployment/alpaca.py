"""Predict a symbol move and submit a paper order through Alpaca."""
import os
import sys

import numpy as np
from alpaca.trading.client import TradingClient
from alpaca.trading.enums import OrderSide, TimeInForce
from alpaca.trading.requests import MarketOrderRequest
from dotenv import find_dotenv, load_dotenv
from flask import Flask, jsonify, request
import yfinance as yf
from tensorflow.keras.models import load_model

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from features import FEATURE_COLUMNS, add_features, load_scaler, scale_history, signal_from_probability

load_dotenv(find_dotenv())

app = Flask(__name__)

MODEL_DIR = os.getenv(
    "MODEL_DIR",
    os.path.join(os.path.dirname(__file__), "..", "ManasTest", "models"),
)


def get_trading_client():
    client_key = os.getenv("ALPACA_API_KEY")
    client_key_secret = os.getenv("ALPACA_API_SECRET")
    if not client_key or not client_key_secret:
        raise RuntimeError("ALPACA_API_KEY and ALPACA_API_SECRET are required")
    return TradingClient(client_key, client_key_secret, paper=True)


@app.route("/predict_and_trade", methods=["POST"])
def predict_and_trade():
    data = request.get_json(silent=True) or {}
    stock_symbol = str(data.get("stock_symbol", "AAPL")).strip()

    try:
        df = yf.download(stock_symbol)
        features = add_features(df, price_col="Close").dropna()
        scaler_path = os.path.join(MODEL_DIR, f"{stock_symbol}.scaler.joblib")
        scaler = load_scaler(scaler_path)
        X_scaled, _ = scale_history(features, scaler)
        X_pred_scaled = X_scaled[-1:]

        model = load_model(os.path.join(MODEL_DIR, f"{stock_symbol}.h5"))
        probability = float(np.asarray(model.predict(X_pred_scaled)).reshape(-1)[0])
        prediction = int(signal_from_probability([probability])[0])

        trading_client = get_trading_client()
        if prediction == 1:
            side = OrderSide.BUY
        else:
            side = OrderSide.SELL
        market_order_data = MarketOrderRequest(
            symbol=stock_symbol,
            qty=1,
            side=side,
            time_in_force=TimeInForce.DAY,
        )
        trading_client.submit_order(order_data=market_order_data)

        return jsonify({"prediction": prediction, "probability": probability})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("PREDICT_PORT", "5002")))
