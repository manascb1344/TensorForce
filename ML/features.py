"""Shared feature engineering and prediction helpers for TensorFlow models.

All classifiers in this repo are trained on a Dense(1, sigmoid) head with 0/1
labels. A sigmoid output is a probability in [0, 1], so predictions must be
thresholded (>= 0.5) rather than compared to 0.
"""

import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    "returns t-1",
    "mean returns 15",
    "mean returns 60",
    "volatility returns 15",
    "volatility returns 60",
]


def add_features(df, price_col="Close"):
    """Build the shared return/rolling feature frame from an OHLCV DataFrame."""
    if price_col not in df.columns:
        raise KeyError(f"price column {price_col!r} not found")
    prices = df[price_col]
    if isinstance(prices, pd.DataFrame):
        prices = prices.iloc[:, 0]
    out = prices.pct_change(1).to_frame("returns")
    out["returns t-1"] = out[["returns"]].shift(1)
    out["mean returns 15"] = out[["returns"]].rolling(15).mean().shift(1)
    out["mean returns 60"] = out[["returns"]].rolling(60).mean().shift(1)
    out["volatility returns 15"] = out[["returns"]].rolling(15).std().shift(1)
    out["volatility returns 60"] = out[["returns"]].rolling(60).std().shift(1)
    return out


def feature_matrix(df):
    """Return the cleaned feature matrix and 0/1 classification labels."""
    features = add_features(df).dropna()
    X = features[FEATURE_COLUMNS].values
    y = np.round(features["returns"].values + 0.5)
    return X, y


def signal_from_probability(probabilities, threshold=0.5):
    """Map sigmoid probabilities to -1/1 signals (1 = bullish)."""
    probs = np.asarray(probabilities).reshape(-1)
    return np.where(probs >= threshold, 1, -1).astype(int)


def scale_history(features_df, scaler=None):
    """Fit (or reuse) a scaler on the historical feature frame.

    Returns (scaled_matrix, scaler). The last row is the prediction row and is
    scaled with statistics from all prior rows instead of refitting on one row.
    """
    from sklearn.preprocessing import StandardScaler

    X = features_df[FEATURE_COLUMNS].values
    if scaler is None:
        scaler = StandardScaler()
        return scaler.fit_transform(X), scaler
    return scaler.transform(X), scaler

def load_scaler(path):
    """Load a saved scikit-learn scaler if present."""
    import os
    import joblib

    if path and os.path.exists(path):
        return joblib.load(path)
    return None
