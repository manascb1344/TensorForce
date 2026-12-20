import sys
import types

import numpy as np
import pandas as pd

from tensorforce_ml.data import download_prices, normalize_ohlcv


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


def test_download_prices_forwards_options_and_normalizes(monkeypatch):
    calls = []
    columns = pd.MultiIndex.from_tuples([("Close", "AAPL"), ("Open", "AAPL")])
    frame = pd.DataFrame(np.ones((2, 2)), columns=columns)

    def fake_download(symbol, **options):
        calls.append((symbol, options))
        return frame

    fake_yf = types.ModuleType("yfinance")
    fake_yf.download = fake_download
    monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

    normalized = download_prices(
        "AAPL", start="2024-01-01", end="2024-02-01", interval="1h"
    )
    symbol, options = calls[0]
    assert symbol == "AAPL"
    assert options["interval"] == "1h"
    assert options["progress"] is False
    assert options["auto_adjust"] is True
    assert options["start"] == "2024-01-01"
    assert options["end"] == "2024-02-01"
    assert "period" not in options
    assert list(normalized.columns) == ["Close", "Open"]

    download_prices("AAPL", auto_adjust=False)
    assert calls[-1][1]["auto_adjust"] is False


def test_download_prices_period_overrides_dates(monkeypatch):
    calls = []
    fake_yf = types.ModuleType("yfinance")
    fake_yf.download = lambda symbol, **options: (
        calls.append((symbol, options)),
        pd.DataFrame({"Close": [1.0]}),
    )[1]
    monkeypatch.setitem(sys.modules, "yfinance", fake_yf)

    download_prices("MSFT", period="5d", start="2020-01-01")
    _, options = calls[0]
    assert options["period"] == "5d"
    assert "start" not in options
    assert "end" not in options
