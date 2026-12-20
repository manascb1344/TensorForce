"""TensorFlow direction classifier coupled to its fitted feature scaler."""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd

from .data import download_prices
from .features import (
    add_features,
    prepare_split,
    scale_history,
    signal_from_probability,
)

MODEL_SUFFIX = ".h5"
SCALER_SUFFIX = ".scaler.joblib"
_SYMBOL_PATTERN = re.compile(r"^[A-Za-z0-9.^=&-]{1,32}$")


def validate_symbol(symbol: str) -> str:
    """Reject empty or path-like ticker symbols."""
    cleaned = str(symbol).strip().upper()
    if not _SYMBOL_PATTERN.fullmatch(cleaned):
        raise ValueError(f"invalid symbol: {symbol!r}")
    return cleaned


@dataclass(frozen=True)
class Prediction:
    """One model output for the latest feature row."""

    probability: float
    signal: int

    def as_dict(self) -> dict[str, float | int]:
        return {"prediction": self.signal, "probability": self.probability}


class PriceDirectionModel:
    """A Keras Dense classifier and the StandardScaler it was trained with."""

    def __init__(self, classifier: object, scaler: object | None = None):
        self.classifier = classifier
        self.scaler = scaler

    @classmethod
    def new(cls, input_dim: int) -> "PriceDirectionModel":
        from tensorflow.keras.layers import Dense
        from tensorflow.keras.models import Sequential

        classifier = Sequential(
            [
                Dense(75, input_shape=(input_dim,), activation="relu"),
                Dense(1, activation="sigmoid"),
            ]
        )
        classifier.compile(loss="binary_crossentropy", optimizer="adam")
        return cls(classifier, None)

    @classmethod
    def train_model(
        cls,
        X_train: np.ndarray,
        y_train: np.ndarray,
        *,
        epochs: int = 15,
        batch_size: int = 150,
        verbose: int = 0,
    ) -> "PriceDirectionModel":
        from sklearn.preprocessing import StandardScaler

        model = cls.new(X_train.shape[1])
        model.scaler = StandardScaler()
        scaled = model.scaler.fit_transform(X_train)
        model.classifier.fit(
            scaled,
            y_train,
            epochs=epochs,
            batch_size=batch_size,
            verbose=verbose,
        )
        return model

    def _require_scaler(self) -> object:
        if self.scaler is None:
            raise RuntimeError("model has no fitted scaler")
        return self.scaler

    def predict_frame(
        self, features_df: pd.DataFrame, threshold: float = 0.5
    ) -> Prediction:
        scaled, _ = scale_history(features_df, self._require_scaler())
        probabilities = np.asarray(self.classifier.predict(scaled, verbose=0)).reshape(
            -1
        )
        probability = float(probabilities[-1])
        signal = int(signal_from_probability([probability], threshold)[0])
        return Prediction(probability=probability, signal=signal)

    def predict_signals(self, features_df: pd.DataFrame) -> np.ndarray:
        scaled, _ = scale_history(features_df, self._require_scaler())
        probabilities = self.classifier.predict(scaled, verbose=0)
        return signal_from_probability(probabilities)

    def save(self, directory: str | Path, symbol: str) -> None:
        import joblib

        symbol = validate_symbol(symbol)
        target = Path(directory)
        target.mkdir(parents=True, exist_ok=True)
        self.classifier.save(target / f"{symbol}{MODEL_SUFFIX}")
        joblib.dump(self._require_scaler(), target / f"{symbol}{SCALER_SUFFIX}")

    @classmethod
    def load(cls, directory: str | Path, symbol: str) -> "PriceDirectionModel":
        import joblib
        from tensorflow.keras.models import load_model

        symbol = validate_symbol(symbol)
        source = Path(directory)
        model_path = source / f"{symbol}{MODEL_SUFFIX}"
        scaler_path = source / f"{symbol}{SCALER_SUFFIX}"
        if not model_path.exists():
            raise FileNotFoundError(f"model not found: {model_path}")
        if not scaler_path.exists():
            raise FileNotFoundError(f"scaler not found: {scaler_path}")
        return cls(load_model(model_path), joblib.load(scaler_path))


def train_symbol(
    symbol: str,
    models_dir: str | Path,
    *,
    epochs: int = 15,
    batch_size: int = 150,
    verbose: int = 0,
) -> PriceDirectionModel:
    """Download history, train a direction model and persist model + scaler."""
    symbol = validate_symbol(symbol)
    frame = download_prices(symbol)
    X_train, _, y_train, _ = prepare_split(frame)
    model = PriceDirectionModel.train_model(
        X_train,
        y_train,
        epochs=epochs,
        batch_size=batch_size,
        verbose=verbose,
    )
    model.save(models_dir, symbol)
    return model


def load_checkpoint(path: str | Path) -> set[str]:
    checkpoint = Path(path)
    if not checkpoint.exists():
        return set()
    return set(checkpoint.read_text(encoding="utf-8").splitlines())


def append_checkpoint(path: str | Path, symbol: str) -> None:
    checkpoint = Path(path)
    checkpoint.parent.mkdir(parents=True, exist_ok=True)
    with checkpoint.open("a", encoding="utf-8") as handle:
        handle.write(f"{symbol}\n")


def feature_frame(symbol: str) -> pd.DataFrame:
    """Download a symbol and return its non-null feature frame."""
    symbol = validate_symbol(symbol)
    frame = download_prices(symbol)
    features = add_features(frame, price_col="Close").dropna()
    if features.empty:
        raise ValueError(f"not enough price history for {symbol}")
    return features
