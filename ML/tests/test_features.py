import numpy as np
import pandas as pd

from tensorforce_ml.features import (
    FEATURE_COLUMNS,
    add_features,
    feature_matrix,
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
