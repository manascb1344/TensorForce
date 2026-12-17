"""Bulk-train one Dense classifier per Nifty-500 symbol and save to models/."""
import os
import sys

import joblib
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler
from tensorflow.keras.layers import Dense
from tensorflow.keras.models import Sequential
import yfinance as yf

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.dirname(BASE_DIR))
from features import FEATURE_COLUMNS, add_features

MODELS_DIR = os.path.join(BASE_DIR, "models")
CHECKPOINT_FILE = os.path.join(BASE_DIR, "checkpoint.txt")


def load_checkpoint():
    if os.path.exists(CHECKPOINT_FILE):
        with open(CHECKPOINT_FILE, "r", encoding="utf-8") as file:
            return set(file.read().splitlines())
    return set()


def save_checkpoint(symbol):
    with open(CHECKPOINT_FILE, "a", encoding="utf-8") as file:
        file.write(f"{symbol}\n")


def train_symbol(stock_symbol, models_dir):
    df = yf.download(stock_symbol)
    features = add_features(df, price_col="Close").dropna()
    X = features[FEATURE_COLUMNS]
    y = np.round(features["returns"] + 0.5).values.reshape(-1, 1)

    split = int(0.80 * len(X))
    X_train, X_test = X.iloc[:split], X.iloc[split:]
    y_train = y[:split]

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)  # kept for evaluation workflows

    classifier = Sequential()
    classifier.add(
        Dense(75, input_shape=(X_train.shape[1],), activation="relu")
    )
    classifier.add(Dense(1, activation="sigmoid"))
    classifier.compile(loss="binary_crossentropy", optimizer="adam")
    classifier.fit(
        X_train_scaled, y_train, epochs=15, batch_size=150, verbose=1
    )

    classifier.save(os.path.join(models_dir, f"{stock_symbol}.h5"))
    joblib.dump(scaler, os.path.join(models_dir, f"{stock_symbol}.scaler.joblib"))
    return X_test_scaled


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)
    data = pd.read_csv(os.path.join(BASE_DIR, "ind_nifty500list.csv"))
    symbol_list_ns = [f"{symbol}.NS" for symbol in data["Symbol"].tolist()]
    processed_symbols = load_checkpoint()

    for stock_symbol in symbol_list_ns:
        if stock_symbol in processed_symbols:
            continue
        try:
            train_symbol(stock_symbol, MODELS_DIR)
            save_checkpoint(stock_symbol)
        except Exception as e:
            print(f"Error processing {stock_symbol}: {e}")

    print("Models saved successfully.")


if __name__ == "__main__":
    main()
