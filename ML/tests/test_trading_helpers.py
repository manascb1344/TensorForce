from datetime import datetime
from zoneinfo import ZoneInfo

import numpy as np

from tensorforce_ml.trading.alpaca import is_us_market_open
from tensorforce_ml.trading.finbert import FinBertSentiment
from tensorforce_ml.trading.lstm import build_sequences
from tensorforce_ml.trading.rf_trader import RandomForestTrader

NEW_YORK = ZoneInfo("America/New_York")


def test_market_hours_gate():
    monday_ten = datetime(2026, 12, 21, 10, 0, tzinfo=NEW_YORK)
    monday_early = datetime(2026, 12, 21, 9, 0, tzinfo=NEW_YORK)
    saturday = datetime(2026, 12, 19, 10, 0, tzinfo=NEW_YORK)
    assert is_us_market_open(monday_ten)
    assert not is_us_market_open(monday_early)
    assert not is_us_market_open(saturday)


def test_finbert_returns_neutral_for_empty_headlines():
    assert FinBertSentiment().estimate([]) == (0.0, "neutral")


def test_lstm_sequences_are_normalised_windows():
    closes = np.arange(1, 13, dtype=float)
    X, y = build_sequences(closes, lookback=5)
    assert X.shape == (7, 5, 1)
    assert y.shape == (7,)
    assert X[0, 0, 0] == 0.0
    assert set(np.unique(y)).issubset({0.0, 1.0})


def test_lstm_keeps_first_window_at_minimum_length():
    X, y = build_sequences(np.arange(1, 7, dtype=float), lookback=5)
    assert X.shape == (1, 5, 1)
    assert y.shape == (1,)


def test_random_forest_features_are_chronological():
    closes = np.array([1, 2, 3, 4, 5, 6, 7], dtype=float)
    X, y = RandomForestTrader.build_features(closes, lookback=5)
    assert X.shape == (2, 5)
    assert X[0].tolist() == [1, 2, 3, 4, 5]
    assert X[1].tolist() == [2, 3, 4, 5, 6]
    assert y.tolist() == [1, 1]
