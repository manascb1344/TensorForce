"""Signal API using the shared feature pipeline and a saved symbol model."""
import os
import sys

import numpy as np
import pandas as pd
from flask import Flask, jsonify
import yfinance as yf
from tensorflow.keras.models import load_model

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from features import FEATURE_COLUMNS, add_features, load_scaler, scale_history, signal_from_probability

app = Flask(__name__)
MODEL_DIR = os.getenv(
    "MODEL_DIR",
    os.path.join(os.path.dirname(__file__), "..", "ManasTest", "models"),
)


def generate_signals(stock_symbol):
    df = yf.download(stock_symbol)
    features = add_features(df, price_col="Close").dropna()
    scaler = load_scaler(os.path.join(MODEL_DIR, f"{stock_symbol}.scaler.joblib"))
    X_scaled, _ = scale_history(features, scaler)

    model = load_model(os.path.join(MODEL_DIR, f"{stock_symbol}.h5"))
    predictions = model.predict(X_scaled)
    signals = signal_from_probability(predictions)

    signals_df = pd.DataFrame({"Date": features.index, "Signal": signals})
    signals_df.set_index("Date", inplace=True)
    return signals_df


@app.route("/get_signals/<stock_symbol>", methods=["GET"])
def get_signals(stock_symbol):
    try:
        signals_df = generate_signals(stock_symbol)
        signals_json = signals_df.to_dict(orient="index")
        return jsonify(signals_json)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=int(os.getenv("PREDICT_PORT", "5004")))
