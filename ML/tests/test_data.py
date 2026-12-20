import numpy as np
import pandas as pd

from tensorforce_ml.data import normalize_ohlcv


def test_normalize_ohlcv_flattens_multiindex_columns():
    columns = pd.MultiIndex.from_tuples([("Close", "AAPL"), ("Open", "AAPL")])
    frame = pd.DataFrame(np.ones((2, 2)), columns=columns)
    normalized = normalize_ohlcv(frame)
    assert list(normalized.columns) == ["Close", "Open"]


def test_normalize_ohlcv_can_lowercase_columns():
    frame = pd.DataFrame({"Adj Close": [1.0], "Close": [2.0]})
    normalized = normalize_ohlcv(frame, lowercase=True)
    assert list(normalized.columns) == ["adj_close", "close"]


def test_normalize_ohlcv_handles_empty_input():
    assert normalize_ohlcv(pd.DataFrame()).empty
    assert normalize_ohlcv(None).empty
