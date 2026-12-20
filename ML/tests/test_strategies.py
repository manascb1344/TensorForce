from datetime import datetime
from types import SimpleNamespace
import sys
import types

import numpy as np
import pandas as pd
import pytest

import tensorforce_ml.trading.strategies as strategies_module


class FakeStrategy:
    pass


def _install_lumibot(monkeypatch):
    lumibot = types.ModuleType("lumibot")
    lumibot.__path__ = []
    strategies_pkg = types.ModuleType("lumibot.strategies")
    strategies_pkg.__path__ = []
    strategy_module = types.ModuleType("lumibot.strategies.strategy")
    strategy_module.Strategy = FakeStrategy
    brokers = types.ModuleType("lumibot.brokers")
    backtesting = types.ModuleType("lumibot.backtesting")
    traders = types.ModuleType("lumibot.traders")
    for name, module in {
        "lumibot": lumibot,
        "lumibot.strategies": strategies_pkg,
        "lumibot.strategies.strategy": strategy_module,
        "lumibot.brokers": brokers,
        "lumibot.backtesting": backtesting,
        "lumibot.traders": traders,
    }.items():
        monkeypatch.setitem(sys.modules, name, module)
    return {
        "brokers": brokers,
        "backtesting": backtesting,
        "traders": traders,
    }


def _install_alpaca_rest(monkeypatch):
    calls = []

    class FakeREST:
        def __init__(self, **kwargs):
            calls.append(kwargs)

    alpaca = types.ModuleType("alpaca_trade_api")
    alpaca.__path__ = []
    rest = types.ModuleType("alpaca_trade_api.rest")
    rest.REST = FakeREST
    alpaca.REST = FakeREST
    alpaca.rest = rest
    monkeypatch.setitem(sys.modules, "alpaca_trade_api", alpaca)
    monkeypatch.setitem(sys.modules, "alpaca_trade_api.rest", rest)
    return calls


def test_sentiment_strategy_initialize_and_helpers(monkeypatch):
    _install_lumibot(monkeypatch)
    rest_calls = _install_alpaca_rest(monkeypatch)
    monkeypatch.setenv("ALPACA_BASE_URL", "https://paper.test")
    monkeypatch.delenv("ALPACA_API_KEY", raising=False)
    monkeypatch.delenv("ALPACA_API_SECRET", raising=False)
    strategy_class = strategies_module._build_sentiment_strategy()

    instance = object.__new__(strategy_class)
    instance.initialize(
        symbol="SPY", cash_at_risk=0.5, api_key="key", api_secret="secret"
    )
    assert instance.symbol == "SPY"
    assert instance.sleeptime == "24H"
    assert isinstance(instance.api, object)
    assert rest_calls[-1] == {
        "base_url": "https://paper.test",
        "key_id": "key",
        "secret_key": "secret",
    }
    assert instance.sentiment.model_name == "ProsusAI/finbert"

    instance.get_cash = lambda: 1000.0
    instance.get_last_price = lambda symbol: 100.0
    assert instance.position_sizing() == (1000.0, 100.0, 5.0)
    instance.get_last_price = lambda symbol: 0.0
    assert instance.position_sizing() == (1000.0, 0.0, 0.0)

    instance.get_datetime = lambda: datetime(2026, 12, 21)
    assert instance.get_dates() == ("2026-12-21", "2026-12-18")

    headlines_seen = []

    class FakeSentiment:
        def estimate(self, headlines):
            headlines_seen.extend(headlines)
            return 0.9, "positive"

    instance.api = SimpleNamespace(
        get_news=lambda **kwargs: [
            SimpleNamespace(headline="nice"),
            SimpleNamespace(_raw={"headline": "raw"}),
            SimpleNamespace(headline=""),
        ]
    )
    instance.sentiment = FakeSentiment()
    assert instance.get_sentiment() == (0.9, "positive")
    assert headlines_seen == ["nice", "raw"]

    monkeypatch.setenv("ALPACA_API_KEY", "env-key")
    monkeypatch.setenv("ALPACA_API_SECRET", "env-secret")
    default_instance = object.__new__(strategy_class)
    default_instance.initialize()
    assert rest_calls[-1]["key_id"] == "env-key"
    assert rest_calls[-1]["secret_key"] == "env-secret"


def test_sentiment_strategy_trading_iterations(monkeypatch):
    _install_lumibot(monkeypatch)
    _install_alpaca_rest(monkeypatch)
    monkeypatch.setenv("ALPACA_BASE_URL", "https://paper.test")
    strategy_class = strategies_module._build_sentiment_strategy()
    instance = object.__new__(strategy_class)
    instance.initialize(api_key="key", api_secret="secret")
    instance.get_cash = lambda: 1000.0
    instance.get_last_price = lambda symbol: 100.0
    orders = []
    submitted = []
    sold = []

    def create_order(*args, **kwargs):
        orders.append((args, kwargs))
        return "order"

    instance.create_order = create_order
    instance.submit_order = lambda order: submitted.append(order)
    instance.sell_all = lambda: sold.append(True)

    instance.get_sentiment = lambda: (0.5, "positive")
    instance.on_trading_iteration()
    assert orders == []

    instance.get_sentiment = lambda: (0.9999, "positive")
    instance.on_trading_iteration()
    assert orders[-1][0] == ("SPY", 5.0, "buy")
    assert orders[-1][1] == {
        "type": "bracket",
        "take_profit_price": 120.0,
        "stop_loss_price": 95.0,
    }
    assert submitted == ["order"]
    assert instance.last_trade == "buy"

    instance.get_sentiment = lambda: (0.9999, "negative")
    instance.on_trading_iteration()
    assert sold == [True]
    assert orders[-1][0] == ("SPY", 5.0, "sell")
    assert orders[-1][1]["take_profit_price"] == 80.0
    assert orders[-1][1]["stop_loss_price"] == 105.0
    assert instance.last_trade == "sell"

    instance.get_last_price = lambda symbol: 2000.0
    count = len(orders)
    instance.on_trading_iteration()
    assert len(orders) == count


def test_run_single_buyer_constructs_broker_and_trader(monkeypatch):
    modules = _install_lumibot(monkeypatch)
    broker_calls = []
    strategy_calls = []
    trader_calls = []

    class FakeAlpacaBroker:
        def __init__(self, kwargs):
            broker_calls.append(kwargs)

    class FakeTrader:
        def __init__(self):
            self.strategies = []
            self.ran = False

        def add_strategy(self, strategy):
            self.strategies.append(strategy)

        def run_all(self):
            self.ran = True
            trader_calls.append(self)

    class FakeStrategyClass:
        def __init__(self, **kwargs):
            strategy_calls.append(kwargs)

    modules["brokers"].Alpaca = FakeAlpacaBroker
    modules["traders"].Trader = FakeTrader
    monkeypatch.setattr(
        strategies_module,
        "_build_sentiment_strategy",
        lambda: FakeStrategyClass,
    )
    strategies_module._run_single_buyer("key", "secret", "SPY")
    assert broker_calls == [{"API_KEY": "key", "API_SECRET": "secret", "PAPER": True}]
    assert strategy_calls[0]["name"] == "mlstrat"
    assert strategy_calls[0]["parameters"]["api_key"] == "key"
    assert trader_calls[0].ran is True
    assert len(trader_calls[0].strategies) == 1


def _fake_torch_module():
    class FakeTensor:
        def __init__(self, data):
            self.data = data

        def to(self, device):
            return self

    class NullContext:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    return SimpleNamespace(
        float32="float32",
        tensor=lambda values, dtype=None: FakeTensor(values),
        no_grad=lambda: NullContext(),
    )


def test_lstm_strategy_branches(monkeypatch):
    _install_lumibot(monkeypatch)
    torch = _fake_torch_module()
    monkeypatch.setitem(sys.modules, "torch", torch)
    rows = 80
    closes = 100 + np.sin(np.linspace(0, 10, rows)) * 5
    frame = pd.DataFrame({"Close": closes})
    monkeypatch.setattr(strategies_module, "download_prices", lambda *a, **k: frame)

    class FakeModel:
        def parameters(self):
            return iter([SimpleNamespace(device="cpu")])

        def __call__(self, tensor):
            return SimpleNamespace(item=lambda: 2.0)

    monkeypatch.setattr(strategies_module, "train_model", lambda *a, **k: FakeModel())
    strategy_class = strategies_module._build_lstm_strategy()
    instance = object.__new__(strategy_class)
    instance.initialize(symbol="SPY")
    assert instance.lookback_window == strategies_module.LOOKBACK
    instance.get_cash = lambda: 1000.0
    instance.get_last_price = lambda symbol: 100.0
    orders = []
    instance.create_order = lambda *args: orders.append(args) or "order"
    instance.submit_order = lambda order: orders.append(("submit", order))
    instance.on_trading_iteration()
    assert orders[0][:3] == ("SPY", 5.0, "buy")
    assert instance.last_trade == "buy"

    class NegativeModel(FakeModel):
        def __call__(self, tensor):
            return SimpleNamespace(item=lambda: -2.0)

    monkeypatch.setattr(
        strategies_module, "train_model", lambda *a, **k: NegativeModel()
    )
    instance.on_trading_iteration()
    assert orders[-2][:3] == ("SPY", 5.0, "sell")
    assert instance.last_trade == "sell"

    monkeypatch.setattr(
        strategies_module, "download_prices", lambda *a, **k: frame.iloc[:0]
    )
    count = len(orders)
    instance.on_trading_iteration()
    assert len(orders) == count

    short_frame = pd.DataFrame({"Close": np.arange(55.0)})
    monkeypatch.setattr(
        strategies_module, "download_prices", lambda *a, **k: short_frame
    )
    instance.on_trading_iteration()
    assert len(orders) == count

    monkeypatch.setattr(strategies_module, "download_prices", lambda *a, **k: frame)
    monkeypatch.setattr(strategies_module, "train_model", lambda *a, **k: FakeModel())
    instance.get_last_price = lambda symbol: 0.0
    instance.on_trading_iteration()
    assert len(orders) == count


def test_run_lstm_backtest_dispatches(monkeypatch):
    modules = _install_lumibot(monkeypatch)
    yahoo_backtesting = object()
    modules["backtesting"].YahooDataBacktesting = yahoo_backtesting
    calls = []

    class FakeStrategy:
        @classmethod
        def backtest(cls, *args, **kwargs):
            calls.append((args, kwargs))

    monkeypatch.setattr(strategies_module, "_build_lstm_strategy", lambda: FakeStrategy)
    strategies_module.run_lstm_backtest("AAPL", "2020-01-01", "2020-12-31")
    assert calls[0][0][0] is yahoo_backtesting
    assert calls[0][1]["parameters"]["symbol"] == "AAPL"
    assert calls[0][1]["parameters"]["lookback_window"] == strategies_module.LOOKBACK
