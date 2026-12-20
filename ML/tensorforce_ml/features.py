"""Shared feature engineering and prediction helpers.

Every direction model in this package consumes the same return/volatility
features and predicts a binary label with a sigmoid head. Predictions are
probabilities in [0, 1], so signals are derived by thresholding, never by
comparing the raw probability with 0.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

_FEATURE_LAGS = (1, 2, 3, 5)
_ROLLING_WINDOWS = (5, 15, 60)

FEATURE_COLUMNS = [
    "returns t-1",
    "returns t-2",
    "returns t-3",
    "returns t-5",
    "mean returns 5",
    "mean returns 15",
    "mean returns 60",
    "volatility returns 5",
    "volatility returns 15",
    "volatility returns 60",
    "momentum 20",
]


def direction_labels(
    returns: np.ndarray | list[float], *, threshold: float = 0.0
) -> np.ndarray:
    """Map returns to binary direction labels (1 when above threshold)."""
    values = np.asarray(returns, dtype=float).reshape(-1)
    if not np.isfinite(values).all():
        raise ValueError("returns must be finite")
    return (values > threshold).astype(float)


def add_features(df: pd.DataFrame, price_col: str = "Close") -> pd.DataFrame:
    """Build the shared return/rolling feature frame from an OHLCV DataFrame."""
    if price_col not in df.columns:
        raise KeyError(f"price column {price_col!r} not found")
    prices = df[price_col]
    if isinstance(prices, pd.DataFrame):
        prices = prices.iloc[:, 0]
    out = prices.pct_change(1).to_frame("returns")
    for lag in _FEATURE_LAGS:
        out[f"returns t-{lag}"] = out[["returns"]].shift(lag)
    for window in _ROLLING_WINDOWS:
        out[f"mean returns {window}"] = out[["returns"]].rolling(window).mean().shift(1)
        out[f"volatility returns {window}"] = (
            out[["returns"]].rolling(window).std().shift(1)
        )
    out["momentum 20"] = prices.pct_change(20).shift(1)
    return out


def feature_matrix(df: pd.DataFrame) -> tuple[np.ndarray, np.ndarray]:
    """Return the cleaned feature matrix and 0/1 classification labels."""
    features = add_features(df).dropna()
    X = features[FEATURE_COLUMNS].to_numpy()
    y = direction_labels(features["returns"].to_numpy())
    return X, y


def prepare_split(
    df: pd.DataFrame, *, train_fraction: float = 0.8
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Split a price history into chronological train/test arrays."""
    X, y = feature_matrix(df)
    if len(X) < 2:
        raise ValueError("not enough rows to build a train/test split")
    split = int(train_fraction * len(X))
    if split < 1 or split >= len(X):
        raise ValueError("train_fraction leaves an empty train or test split")
    return (
        X[:split],
        X[split:],
        y[:split].reshape(-1, 1),
        y[split:].reshape(-1, 1),
    )


def signal_from_probability(
    probabilities: np.ndarray, threshold: float = 0.5
) -> np.ndarray:
    """Map sigmoid probabilities to -1/1 signals (1 means bullish)."""
    probs = np.asarray(probabilities).reshape(-1)
    return np.where(probs >= threshold, 1, -1).astype(int)


def scale_history(
    features_df: pd.DataFrame, scaler: object | None = None
) -> tuple[np.ndarray, object]:
    """Scale a feature frame with an existing scaler, fitting one if absent.

    The prediction row is always transformed with statistics from the
    historical rows (or the saved scaler), never refitted on a single row.
    """
    X = features_df[FEATURE_COLUMNS].to_numpy()
    if scaler is None:
        from sklearn.preprocessing import StandardScaler

        scaler = StandardScaler()
        return scaler.fit_transform(X), scaler
    return scaler.transform(X), scaler


def load_scaler(path: str | None) -> object | None:
    """Load a saved scikit-learn scaler if the file exists."""
    if not path:
        return None
    from pathlib import Path

    scaler_path = Path(path)
    if not scaler_path.exists():
        return None
    import joblib

    return joblib.load(scaler_path)
