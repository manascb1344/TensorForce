import numpy as np
import pandas as pd
import yfinance as yf


def preprocessdata_yf(symbol):
    df = yf.download(symbol).dropna()
    if isinstance(df.columns, pd.MultiIndex):
        df.columns = df.columns.get_level_values(0)
    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    df.index.name = "time"
    df = df.drop(columns=["adj_close"], errors="ignore")
    return df
