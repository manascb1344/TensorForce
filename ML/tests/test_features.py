import numpy as np
import pandas as pd
import pytest

from tensorforce_ml.features import (
    FEATURE_COLUMNS,
    add_features,
    direction_labels,
    feature_matrix,
    load_scaler,
    prepare_split,
    scale_history,
    signal_from_probability,
)


def _price_frame(rows: int = 100) -> pd.DataFrame:
    index = pd.date_range("2024-01-01", periods=rows, freq="D")
    return pd.DataFrame({"Close": np.linspace(100, 150, rows)}, index=index)


def test_add_features_builds_expected_columns():
    out = add_features(_price_frame())
    assert set(FEATURE_COLUMNS).issubset(out.columns)
    assert not out[FEATURE_COLUMNS].tail(1).isna().any().any()


def test_add_features_handles_multiindex_close():
    columns = pd.MultiIndex.from_tuples([("Close", "AAPL"), ("Open", "AAPL")])
    df = pd.DataFrame(np.ones((100, 2)), columns=columns)
    out = add_features(df)
    assert "returns" in out.columns


def test_add_features_rejects_missing_price_column():
    try:
        add_features(pd.DataFrame({"Open": [1.0, 2.0]}))
    except KeyError:
        return
    raise AssertionError("expected KeyError")


def test_signal_uses_probability_threshold():
    probs = np.array([[0.73], [0.21], [0.5], [0.49]])
    assert signal_from_probability(probs).tolist() == [1, -1, 1, -1]


def test_feature_matrix_and_split_are_chronological():
    df = _price_frame(140)
    X, y = feature_matrix(df)
    assert X.shape[1] == len(FEATURE_COLUMNS)
    assert set(np.unique(y)).issubset({0.0, 1.0})
    X_train, X_test, y_train, y_test = prepare_split(df)
    assert len(X_train) + len(X_test) == len(X)
    assert len(y_train) == len(X_train)
    assert len(y_test) == len(X_test)
    assert np.array_equal(X_train[0], X[0])


def test_scale_history_uses_existing_scaler():
    class DummyScaler:
        def transform(self, values):
            return values * 2

    features = add_features(_price_frame()).dropna()
    scaled, scaler = scale_history(features, DummyScaler())
    assert isinstance(scaler, DummyScaler)
    assert np.allclose(scaled, features[FEATURE_COLUMNS].to_numpy() * 2)


def test_direction_labels_are_always_binary_even_for_large_returns():
    labels = direction_labels(np.array([-0.2, 0.0, 0.001, 0.5, 9.5]))
    assert labels.tolist() == [0.0, 0.0, 1.0, 1.0, 1.0]


def test_direction_labels_reject_non_finite_returns():
    try:
        direction_labels([0.1, float("nan")])
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def test_feature_matrix_labels_never_exceed_binary_range():
    closes = np.linspace(100.0, 140.0, 130)
    closes[-5:] *= 3.0
    index = pd.date_range("2024-01-01", periods=len(closes), freq="D")
    X, y = feature_matrix(pd.DataFrame({"Close": closes}, index=index))
    assert X.shape[0] == y.shape[0]
    assert set(np.unique(y)).issubset({0.0, 1.0})


def test_prepare_split_rejects_short_or_degenerate_frames():
    with pytest.raises(ValueError, match="not enough rows"):
        prepare_split(_price_frame(rows=10))
    with pytest.raises(ValueError, match="train_fraction"):
        prepare_split(_price_frame(rows=140), train_fraction=1.0)
    with pytest.raises(ValueError, match="train_fraction"):
        prepare_split(_price_frame(rows=140), train_fraction=0.0)


def test_features_do_not_use_same_row_close():
    index = pd.date_range("2024-01-01", periods=100, freq="D")
    base = np.linspace(100.0, 130.0, 100)
    original = add_features(pd.DataFrame({"Close": base}, index=index))
    changed = base.copy()
    changed[-1] = 500.0
    modified = add_features(pd.DataFrame({"Close": changed}, index=index))
    assert np.allclose(
        original[FEATURE_COLUMNS].iloc[-1].to_numpy(),
        modified[FEATURE_COLUMNS].iloc[-1].to_numpy(),
    )
    assert original["returns"].iloc[-1] != modified["returns"].iloc[-1]


def test_scale_history_fits_scaler_when_absent():
    features = add_features(_price_frame(rows=120)).dropna()
    scaled, scaler = scale_history(features)
    assert scaled.shape == (len(features), len(FEATURE_COLUMNS))
    assert hasattr(scaler, "mean_")
    assert np.allclose(scaled.mean(axis=0), 0.0, atol=1e-9)


def test_load_scaler_missing_or_present(tmp_path):
    import joblib

    assert load_scaler(None) is None
    assert load_scaler(str(tmp_path / "missing.joblib")) is None
    target = tmp_path / "scaler.joblib"
    joblib.dump({"kind": "dummy"}, target)
    assert load_scaler(str(target)) == {"kind": "dummy"}
