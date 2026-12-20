"""Market data download and column normalisation."""

from __future__ import annotations

import pandas as pd


def normalize_ohlcv(
    df: pd.DataFrame | None, *, lowercase: bool = False
) -> pd.DataFrame:
    """Flatten yfinance multi-index columns and normalise column names."""
    if df is None or df.empty:
        return pd.DataFrame()
    frame = df.copy()
    if isinstance(frame.columns, pd.MultiIndex):
        frame.columns = frame.columns.get_level_values(0)
    frame.columns = [str(column).strip() for column in frame.columns]
    if lowercase:
        frame.columns = [column.lower().replace(" ", "_") for column in frame.columns]
        frame.index.name = frame.index.name or "time"
    return frame


def download_prices(
    symbol: str,
    *,
    start: str | None = None,
    end: str | None = None,
    period: str | None = None,
    interval: str = "1d",
    auto_adjust: bool = True,
) -> pd.DataFrame:
    """Download adjusted OHLCV history for one symbol from Yahoo Finance."""
    import yfinance as yf

    options: dict[str, object] = {
        "interval": interval,
        "progress": False,
        "auto_adjust": auto_adjust,
    }
    if period:
        options["period"] = period
    else:
        if start:
            options["start"] = start
        if end:
            options["end"] = end

    frame = yf.download(symbol, **options)
    return normalize_ohlcv(frame)
