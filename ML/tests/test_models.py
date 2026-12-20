import sys
import types
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

import tensorforce_ml.models as models_module
from tensorforce_ml.features import FEATURE_COLUMNS, add_features
from tensorforce_ml.models import (
    METADATA_SUFFIX,
    Prediction,
    PriceDirectionModel,
    evaluate_symbol,
    feature_frame,
    load_checkpoint,
    append_checkpoint,
    train_symbol,
    validate_symbol,
)


class DummyScaler:
    def transform(self, values):
        return np.asarray(values) * 2.0


class MismatchedScaler:
    n_features_in_ = 5

    def transform(self, values):
        return values


class DummyClassifier:
    def __init__(self, probabilities=None):
        self.probabilities = (
            None if probabilities is None else np.asarray(probabilities).reshape(-1, 1)
        )
        self.saved = None

    def predict(self, values, verbose=0):
        if self.probabilities is not None:
            return self.probabilities
        count = len(values)
        return np.linspace(0.1, 0.9, count).reshape(-1, 1)

    def save(self, path):
        self.saved = Path(path)
        Path(path).write_text("fake-model", encoding="utf-8")


def _oscillating_frame(rows=140):
    index = pd.bdate_range("2024-01-01", periods=rows)
    prices = 100.0 + np.sin(np.linspace(0, 12, rows)) * 5.0 + np.linspace(0, 3, rows)
    return pd.DataFrame({"Close": prices}, index=index)


def _fake_tensorflow(load_model):
    tensorflow = types.ModuleType("tensorflow")
    keras = types.ModuleType("tensorflow.keras")
    keras.__path__ = []
    keras_models = types.ModuleType("tensorflow.keras.models")
    keras_models.load_model = load_model
    tensorflow.keras = keras
    keras.models = keras_models
    return {
        "tensorflow": tensorflow,
        "tensorflow.keras": keras,
        "tensorflow.keras.models": keras_models,
    }


def test_validate_symbol_accepts_tickers():
    assert validate_symbol(" infy.ns ") == "INFY.NS"
    assert validate_symbol("^NSEI") == "^NSEI"
    assert validate_symbol("M&M") == "M&M"
    assert validate_symbol("ARE&M") == "ARE&M"


@pytest.mark.parametrize("symbol", ["", "../etc", "AAPL/../x", "A" * 40])
def test_validate_symbol_rejects_path_like_input(symbol):
    with pytest.raises(ValueError):
        validate_symbol(symbol)


def test_prediction_as_dict():
    assert Prediction(0.7, 1).as_dict() == {"prediction": 1, "probability": 0.7}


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


def test_evaluate_symbol_alias_matches_method():
    model = PriceDirectionModel(
        DummyClassifier([0.9, 0.2]),
        DummyScaler(),
    )
    result = evaluate_symbol(model, np.ones((2, 5)), np.array([1, 0]))
    assert result["accuracy"] == pytest.approx(1.0)


def test_predict_frame_and_signals_use_saved_scaler():
    features = add_features(_oscillating_frame()).dropna()
    model = PriceDirectionModel(
        DummyClassifier([0.8]),
        DummyScaler(),
    )
    prediction = model.predict_frame(features.tail(1), threshold=0.75)
    assert prediction.probability == pytest.approx(0.8)
    assert prediction.signal == 1

    signals = PriceDirectionModel(DummyClassifier(), DummyScaler()).predict_signals(
        features.tail(4)
    )
    assert signals.tolist() == [-1, -1, 1, 1]


def test_model_without_scaler_rejects_prediction():
    model = PriceDirectionModel(DummyClassifier([0.5]))
    features = add_features(_oscillating_frame()).dropna().tail(1)
    with pytest.raises(RuntimeError, match="no fitted scaler"):
        model.predict_frame(features)


def test_model_save_and_load_roundtrip(monkeypatch, tmp_path):
    model = PriceDirectionModel(
        DummyClassifier([0.8]),
        DummyScaler(),
        metadata={"symbol": "AAPL", "metrics": {"accuracy": 0.6}},
    )
    model.save(tmp_path, "aapl")
    assert (tmp_path / "AAPL.h5").exists()
    assert (tmp_path / "AAPL.scaler.joblib").exists()
    assert (tmp_path / f"AAPL{METADATA_SUFFIX}").exists()

    for name, module in _fake_tensorflow(lambda path: DummyClassifier([0.25])).items():
        monkeypatch.setitem(sys.modules, name, module)

    loaded = PriceDirectionModel.load(tmp_path, "aapl")
    assert loaded.metadata["symbol"] == "AAPL"
    assert loaded.scaler.transform(np.ones((1, 5))).tolist() == [[2, 2, 2, 2, 2]]
    assert loaded.classifier.probabilities.tolist() == [[0.25]]


def test_model_load_reports_missing_files(tmp_path):
    with pytest.raises(FileNotFoundError, match="model not found"):
        PriceDirectionModel.load(tmp_path, "AAPL")
    (tmp_path / "AAPL.h5").write_text("x", encoding="utf-8")
    with pytest.raises(FileNotFoundError, match="scaler not found"):
        PriceDirectionModel.load(tmp_path, "AAPL")


def test_model_load_rejects_mismatched_feature_schema(monkeypatch, tmp_path):
    import joblib

    model = PriceDirectionModel(DummyClassifier([0.5]), MismatchedScaler())
    model.classifier.save(tmp_path / "AAPL.h5")
    joblib.dump(model.scaler, tmp_path / "AAPL.scaler.joblib")
    with pytest.raises(ValueError, match="retrain the model"):
        PriceDirectionModel.load(tmp_path, "AAPL")

    model = PriceDirectionModel(DummyClassifier([0.5]), DummyScaler())
    model.classifier.save(tmp_path / "MSFT.h5")
    joblib.dump(model.scaler, tmp_path / "MSFT.scaler.joblib")
    (tmp_path / "MSFT.metadata.json").write_text(
        '{"feature_columns": ["old"]}', encoding="utf-8"
    )
    with pytest.raises(ValueError, match="feature schema"):
        PriceDirectionModel.load(tmp_path, "MSFT")


def test_train_model_scales_features_and_calls_fit(monkeypatch):
    recorded = {}

    class FitClassifier:
        def fit(self, scaled, y_train, **kwargs):
            recorded["scaled"] = np.asarray(scaled)
            recorded["y"] = np.asarray(y_train)
            recorded.update(kwargs)

    model = PriceDirectionModel(FitClassifier())
    monkeypatch.setattr(
        PriceDirectionModel,
        "new",
        classmethod(lambda cls, input_dim: model),
    )
    X = np.array([[1.0, 2.0], [3.0, 4.0], [5.0, 6.0]])
    y = np.array([[0.0], [1.0], [1.0]])
    result = PriceDirectionModel.train_model(X, y, epochs=3, batch_size=2, verbose=0)
    assert result is model
    assert recorded["epochs"] == 3
    assert recorded["batch_size"] == 2
    assert recorded["shuffle"] is False
    assert recorded["validation_split"] == pytest.approx(0.1)
    assert np.allclose(recorded["scaled"].mean(axis=0), 0.0)
    assert recorded["y"].tolist() == [[0.0], [1.0], [1.0]]
    assert model.scaler is not None


def test_model_new_builds_regularized_network(monkeypatch):
    layers = []

    class FakeLayer:
        def __init__(self, *args, **kwargs):
            self.args = args
            self.kwargs = kwargs
            layers.append((type(self).__name__, args, kwargs))

    class FakeDense(FakeLayer):
        pass

    class FakeDropout(FakeLayer):
        pass

    class FakeSequential:
        def __init__(self, items):
            self.items = items
            self.compiled = None

        def compile(self, **kwargs):
            self.compiled = kwargs

    tensorflow = types.ModuleType("tensorflow")
    tensorflow.__path__ = []
    keras = types.ModuleType("tensorflow.keras")
    keras.__path__ = []
    keras_layers = types.ModuleType("tensorflow.keras.layers")
    keras_layers.Dense = FakeDense
    keras_layers.Dropout = FakeDropout
    keras_models = types.ModuleType("tensorflow.keras.models")
    keras_models.Sequential = FakeSequential
    keras.layers = keras_layers
    keras.models = keras_models
    for name, module in {
        "tensorflow": tensorflow,
        "tensorflow.keras": keras,
        "tensorflow.keras.layers": keras_layers,
        "tensorflow.keras.models": keras_models,
    }.items():
        monkeypatch.setitem(sys.modules, name, module)

    model = PriceDirectionModel.new(11)
    assert isinstance(model.classifier, FakeSequential)
    assert [name for name, _, _ in layers] == [
        "FakeDense",
        "FakeDropout",
        "FakeDense",
        "FakeDense",
    ]
    assert layers[-1][1][0] == 1
    assert model.classifier.compiled["loss"] == "binary_crossentropy"
    assert model.classifier.compiled["metrics"] == ["accuracy"]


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
    assert metadata["feature_columns"] == FEATURE_COLUMNS
    assert "metrics" in metadata
    assert "baseline_accuracy" in metadata["metrics"]
    assert "trained_at" in metadata
    assert metadata["data_start"] <= metadata["data_end"]


def test_checkpoint_helpers(monkeypatch, tmp_path):
    checkpoint = tmp_path / "nested" / "checkpoint.txt"
    assert load_checkpoint(checkpoint) == set()
    append_checkpoint(checkpoint, "AAPL")
    append_checkpoint(checkpoint, "MSFT")
    assert load_checkpoint(checkpoint) == {"AAPL", "MSFT"}


def test_feature_frame_downloads_and_rejects_short_history(monkeypatch):
    monkeypatch.setattr(
        models_module, "download_prices", lambda symbol: _oscillating_frame()
    )
    frame = feature_frame("aapl")
    assert not frame.empty
    assert set(FEATURE_COLUMNS).issubset(frame.columns)

    monkeypatch.setattr(
        models_module,
        "download_prices",
        lambda symbol: _oscillating_frame(rows=20),
    )
    with pytest.raises(ValueError, match="not enough price history"):
        feature_frame("AAPL")
