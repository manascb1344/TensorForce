import numpy as np
import pandas as pd
import pytest

import tensorforce_ml.models as models_module
from tensorforce_ml.models import PriceDirectionModel, train_symbol, validate_symbol


class DummyScaler:
    def transform(self, values):
        return np.asarray(values) * 2.0


class DummyClassifier:
    def __init__(self, probabilities=None):
        self.probabilities = (
            None if probabilities is None else np.asarray(probabilities).reshape(-1, 1)
        )

    def predict(self, values, verbose=0):
        if self.probabilities is not None:
            return self.probabilities
        count = len(values)
        return np.linspace(0.1, 0.9, count).reshape(-1, 1)


def _oscillating_frame(rows=140):
    index = pd.bdate_range("2024-01-01", periods=rows)
    prices = 100.0 + np.sin(np.linspace(0, 12, rows)) * 5.0 + np.linspace(0, 3, rows)
    return pd.DataFrame({"Close": prices}, index=index)


def test_validate_symbol_accepts_tickers():
    assert validate_symbol(" infy.ns ") == "INFY.NS"
    assert validate_symbol("^NSEI") == "^NSEI"
    assert validate_symbol("M&M") == "M&M"
    assert validate_symbol("ARE&M") == "ARE&M"


@pytest.mark.parametrize("symbol", ["", "../etc", "AAPL/../x", "A" * 40])
def test_validate_symbol_rejects_path_like_input(symbol):
    with pytest.raises(ValueError):
        validate_symbol(symbol)


def test_model_evaluate_uses_saved_scaler_and_metrics():
    model = PriceDirectionModel(
        DummyClassifier([0.9, 0.2, 0.7, 0.1]),
        DummyScaler(),
    )
    metrics = model.evaluate(
        np.ones((4, 5)),
        np.array([[1], [0], [1], [0]]),
    )
    assert metrics["accuracy"] == pytest.approx(1.0)
    assert metrics["roc_auc"] == pytest.approx(1.0)


def test_train_symbol_evaluates_holdout_and_records_metadata(monkeypatch):
    captured = {}

    def fake_train_model(
        cls, X_train, y_train, *, epochs=15, batch_size=150, verbose=0
    ):
        return PriceDirectionModel(DummyClassifier(), DummyScaler())

    def fake_save(self, directory, symbol):
        captured["directory"] = directory
        captured["symbol"] = symbol
        captured["metadata"] = self.metadata

    monkeypatch.setattr(
        models_module, "download_prices", lambda symbol: _oscillating_frame()
    )
    monkeypatch.setattr(
        PriceDirectionModel, "train_model", classmethod(fake_train_model)
    )
    monkeypatch.setattr(PriceDirectionModel, "save", fake_save)

    model = train_symbol("infy.ns", "/tmp/models")

    assert model.metadata is not None
    metadata = model.metadata
    assert captured["symbol"] == "INFY.NS"
    assert metadata["symbol"] == "INFY.NS"
    assert metadata["n_train"] + metadata["n_test"] > 0
    assert metadata["threshold"] == 0.5
    assert "metrics" in metadata
    assert "baseline_accuracy" in metadata["metrics"]
    assert metadata["feature_columns"]
    assert "trained_at" in metadata
