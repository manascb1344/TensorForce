import numpy as np
import pandas as pd

from features import FEATURE_COLUMNS, add_features, signal_from_probability


def test_add_features_builds_expected_columns():
    index = pd.date_range("2024-01-01", periods=100, freq="D")
    df = pd.DataFrame({"Close": np.linspace(100, 150, 100)}, index=index)
    out = add_features(df)
    assert set(FEATURE_COLUMNS).issubset(out.columns)
    assert not out[FEATURE_COLUMNS].tail(1).isna().any().any()


def test_add_features_handles_multiindex_close():
    columns = pd.MultiIndex.from_tuples([("Close", "AAPL"), ("Open", "AAPL")])
    df = pd.DataFrame(np.ones((100, 2)), columns=columns)
    out = add_features(df)
    assert "returns" in out.columns


def test_signal_uses_probability_threshold():
    probs = np.array([[0.73], [0.21], [0.5], [0.49]])
    assert signal_from_probability(probs).tolist() == [1, -1, 1, -1]
