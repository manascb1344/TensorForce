"""Prediction API for a symbol model trained by h5create.py."""
import os
import sys

import numpy as np
from flask import Flask, jsonify, request
from tensorflow.keras.models import load_model
import yfinance as yf

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from features import FEATURE_COLUMNS, add_features, load_scaler, scale_history, signal_from_probability

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")

app = Flask(__name__)


@app.route("/predict", methods=["POST"])
def predict():
    data = request.get_json(silent=True) or {}
    stock_symbol = str(data.get("stock_symbol", "INFY.NS")).strip()

    try:
        df = yf.download(stock_symbol)
        features = add_features(df, price_col="Close").dropna()
        scaler_path = os.path.join(MODELS_DIR, f"{stock_symbol}.scaler.joblib")
        scaler = load_scaler(scaler_path)
        X_scaled, _ = scale_history(features, scaler)
        X_pred_scaled = X_scaled[-1:]

        model_path = os.path.join(MODELS_DIR, f"{stock_symbol}.h5")
        model = load_model(model_path)
        probability = float(np.asarray(model.predict(X_pred_scaled)).reshape(-1)[0])
        prediction = int(signal_from_probability([probability])[0])

        return jsonify({"prediction": prediction, "probability": probability})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("PREDICT_PORT", "5001")))
