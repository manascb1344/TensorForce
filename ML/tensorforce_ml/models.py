"""TensorFlow direction classifier coupled to its fitted feature scaler."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from .data import download_prices
from .evaluation import classification_metrics
from .features import (
    FEATURE_COLUMNS,
    add_features,
    prepare_split,
    scale_history,
    signal_from_probability,
)

MODEL_SUFFIX = ".h5"
SCALER_SUFFIX = ".scaler.joblib"
METADATA_SUFFIX = ".metadata.json"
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

    def __init__(
        self,
        classifier: object,
        scaler: object | None = None,
        metadata: dict | None = None,
    ):
        self.classifier = classifier
        self.scaler = scaler
        self.metadata = metadata

    @classmethod
    def new(cls, input_dim: int) -> "PriceDirectionModel":
        from tensorflow.keras.layers import Dense, Dropout
        from tensorflow.keras.models import Sequential

        classifier = Sequential(
            [
                Dense(128, input_shape=(input_dim,), activation="relu"),
                Dropout(0.2),
                Dense(64, activation="relu"),
                Dense(1, activation="sigmoid"),
            ]
        )
        classifier.compile(
            loss="binary_crossentropy",
            optimizer="adam",
            metrics=["accuracy"],
        )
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
        validation_split: float = 0.1,
    ) -> "PriceDirectionModel":
        from sklearn.preprocessing import StandardScaler

        model = cls.new(X_train.shape[1])
        model.scaler = StandardScaler()
        scaled = model.scaler.fit_transform(X_train)
        fit_options: dict[str, object] = {
            "epochs": epochs,
            "batch_size": batch_size,
            "verbose": verbose,
            "shuffle": False,
        }
        if validation_split > 0:
            fit_options["validation_split"] = validation_split
        model.classifier.fit(scaled, y_train, **fit_options)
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

    def evaluate(
        self,
        X: np.ndarray,
        y: np.ndarray,
        *,
        threshold: float = 0.5,
    ) -> dict[str, float | int | None]:
        """Evaluate raw feature rows/labels using this model's saved scaler."""
        scaler = self._require_scaler()
        scaled = scaler.transform(np.asarray(X))
        probabilities = np.asarray(self.classifier.predict(scaled, verbose=0)).reshape(
            -1
        )
        return classification_metrics(y, probabilities, threshold=threshold)

    def save(self, directory: str | Path, symbol: str) -> None:
        import joblib

        symbol = validate_symbol(symbol)
        target = Path(directory)
        target.mkdir(parents=True, exist_ok=True)
        self.classifier.save(target / f"{symbol}{MODEL_SUFFIX}")
        joblib.dump(self._require_scaler(), target / f"{symbol}{SCALER_SUFFIX}")
        if self.metadata is not None:
            (target / f"{symbol}{METADATA_SUFFIX}").write_text(
                json.dumps(self.metadata, indent=2, sort_keys=True) + "\n",
                encoding="utf-8",
            )

    @classmethod
    def load(cls, directory: str | Path, symbol: str) -> "PriceDirectionModel":
        import joblib

        symbol = validate_symbol(symbol)
        source = Path(directory)
        model_path = source / f"{symbol}{MODEL_SUFFIX}"
        scaler_path = source / f"{symbol}{SCALER_SUFFIX}"
        metadata_path = source / f"{symbol}{METADATA_SUFFIX}"
        if not model_path.exists():
            raise FileNotFoundError(f"model not found: {model_path}")
        if not scaler_path.exists():
            raise FileNotFoundError(f"scaler not found: {scaler_path}")
        metadata = None
        if metadata_path.exists():
            try:
                metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                metadata = None
        if isinstance(metadata, dict):
            expected_columns = metadata.get("feature_columns")
            if isinstance(expected_columns, list) and expected_columns != list(
                FEATURE_COLUMNS
            ):
                raise ValueError(
                    f"model {symbol} feature schema does not match the current "
                    "feature set; retrain the model"
                )
        scaler = joblib.load(scaler_path)
        if hasattr(scaler, "n_features_in_") and int(scaler.n_features_in_) != len(
            FEATURE_COLUMNS
        ):
            raise ValueError(
                f"model {symbol} expects {scaler.n_features_in_} features but "
                f"the current feature set has {len(FEATURE_COLUMNS)}; retrain "
                "the model"
            )
        from tensorflow.keras.models import load_model

        return cls(load_model(model_path), scaler, metadata)


def evaluate_symbol(
    model: PriceDirectionModel,
    X: np.ndarray,
    y_true: np.ndarray,
) -> dict[str, float | int | None]:
    """Public alias for evaluating a trained model on held-out rows."""
    return model.evaluate(X, y_true)


def train_symbol(
    symbol: str,
    models_dir: str | Path,
    *,
    epochs: int = 15,
    batch_size: int = 150,
    verbose: int = 0,
    threshold: float = 0.5,
) -> PriceDirectionModel:
    """Download history, train a direction model and persist model + scaler.

    The chronological hold-out split is now evaluated and the metrics plus a
    train-majority baseline are written to ``<SYMBOL>.metadata.json``.
    """
    symbol = validate_symbol(symbol)
    frame = download_prices(symbol)
    X_train, X_test, y_train, y_test = prepare_split(frame)
    model = PriceDirectionModel.train_model(
        X_train,
        y_train,
        epochs=epochs,
        batch_size=batch_size,
        verbose=verbose,
    )
    metrics = model.evaluate(X_test, y_test, threshold=threshold)
    train_labels = np.asarray(y_train).reshape(-1)
    majority_label = 1.0 if float(train_labels.mean()) >= 0.5 else 0.0
    test_labels = np.asarray(y_test).reshape(-1)
    metadata: dict[str, object] = {
        "symbol": symbol,
        "feature_columns": list(FEATURE_COLUMNS),
        "threshold": threshold,
        "n_train": int(len(X_train)),
        "n_test": int(len(X_test)),
        "majority_label": majority_label,
        "train_majority_test_accuracy": float(np.mean(test_labels == majority_label)),
        "epochs": epochs,
        "batch_size": batch_size,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "metrics": metrics,
    }
    if isinstance(frame.index, pd.DatetimeIndex) and len(frame.index) > 0:
        metadata["data_start"] = str(frame.index[0].date())
        metadata["data_end"] = str(frame.index[-1].date())
    model.metadata = metadata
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
