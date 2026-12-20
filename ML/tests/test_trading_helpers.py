from datetime import datetime
from types import SimpleNamespace
from zoneinfo import ZoneInfo
import sys
import types

import numpy as np
import pandas as pd
import pytest

import tensorforce_ml.trading.alpaca as alpaca_module
import tensorforce_ml.trading.lstm as lstm_module
import tensorforce_ml.trading.rf_trader as rf_module
from tensorforce_ml.trading.alpaca import (
    create_trading_client,
    is_us_market_open,
    submit_market_order,
)
from tensorforce_ml.trading.finbert import FinBertSentiment
from tensorforce_ml.trading.lstm import build_sequences, latest_sequence, train_model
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


def test_market_hours_boundaries_and_timezones():
    monday = datetime(2026, 12, 21)
    assert is_us_market_open(monday.replace(hour=9, minute=30))
    assert not is_us_market_open(monday.replace(hour=16, minute=0))
    utc_open = datetime(2026, 12, 21, 14, 30, tzinfo=ZoneInfo("UTC"))
    utc_close = datetime(2026, 12, 21, 21, 0, tzinfo=ZoneInfo("UTC"))
    assert is_us_market_open(utc_open)
    assert not is_us_market_open(utc_close)


def test_create_trading_client_and_submit_order(monkeypatch):
    created = []
    submitted = []

    class FakeTradingClient:
        def __init__(self, key, secret, paper=True):
            created.append((key, secret, paper))

        def submit_order(self, order_data):
            submitted.append(order_data)
            return {"id": "order-1"}

    alpaca = types.ModuleType("alpaca")
    alpaca.__path__ = []
    trading = types.ModuleType("alpaca.trading")
    trading.__path__ = []
    client_module = types.ModuleType("alpaca.trading.client")
    client_module.TradingClient = FakeTradingClient
    enums = types.ModuleType("alpaca.trading.enums")
    enums.OrderSide = SimpleNamespace(BUY="BUY", SELL="SELL")
    enums.TimeInForce = SimpleNamespace(DAY="DAY")
    requests = types.ModuleType("alpaca.trading.requests")

    class FakeRequest:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    requests.MarketOrderRequest = FakeRequest
    for name, module in {
        "alpaca": alpaca,
        "alpaca.trading": trading,
        "alpaca.trading.client": client_module,
        "alpaca.trading.enums": enums,
        "alpaca.trading.requests": requests,
    }.items():
        monkeypatch.setitem(sys.modules, name, module)

    monkeypatch.setenv("ALPACA_API_KEY", "key")
    monkeypatch.setenv("ALPACA_API_SECRET", "secret")
    monkeypatch.delenv("ALPACA_CLIENT_KEY", raising=False)
    monkeypatch.delenv("ALPACA_CLIENT_SECRET_KEY", raising=False)
    client = create_trading_client(paper=False)
    assert isinstance(client, FakeTradingClient)
    assert created == [("key", "secret", False)]

    monkeypatch.setattr(
        alpaca_module,
        "create_trading_client",
        lambda *, paper=True: FakeTradingClient("key", "secret", paper),
    )
    result = submit_market_order("AAPL", "buy", qty=2, paper=False)
    assert result == {"id": "order-1"}
    assert submitted[0].kwargs == {
        "symbol": "AAPL",
        "qty": 2,
        "side": "BUY",
        "time_in_force": "DAY",
    }
    submit_market_order("MSFT", "cover", qty=1)
    assert submitted[1].kwargs["side"] == "SELL"


def test_finbert_estimate_uses_loaded_engine():
    class FakeScores:
        def __init__(self, values):
            self.values = values

        def mean(self, dim):
            return self

        def __getitem__(self, index):
            return self.values[index]

    class FakeTorch:
        @staticmethod
        def softmax(logits, dim=-1):
            return FakeScores([0.1, 0.7, 0.2])

        @staticmethod
        def argmax(scores):
            return 1

        @staticmethod
        def no_grad():
            return pytest.MonkeyPatch.context() if False else _NullContext()

    class _NullContext:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    class FakeInputs(dict):
        def __init__(self, texts):
            super().__init__(input_ids=texts)
            self.texts = texts

        def to(self, device):
            self.device = device
            return self

    class FakeTokenizer:
        def __call__(
            self, headlines, return_tensors=None, padding=None, truncation=None
        ):
            self.called_with = headlines
            return FakeInputs(headlines)

    class FakeModel:
        def __call__(self, **inputs):
            return SimpleNamespace(logits=object())

    sentiment = FinBertSentiment()
    tokenizer = FakeTokenizer()
    sentiment._engine = (FakeTorch, "cpu", tokenizer, FakeModel())
    probability, label = sentiment.estimate(["good news"])
    assert probability == pytest.approx(0.7)
    assert label == "negative"
    assert tokenizer.called_with == ["good news"]


def test_finbert_load_uses_cpu_without_cuda(monkeypatch):
    loaded = []

    class FakeModel:
        def to(self, device):
            self.device = device
            return self

    model = FakeModel()
    tokenizer = object()
    torch = types.ModuleType("torch")
    torch.cuda = SimpleNamespace(is_available=lambda: False)
    transformers = types.ModuleType("transformers")
    transformers.AutoTokenizer = SimpleNamespace(
        from_pretrained=lambda name: loaded.append(("tokenizer", name)) or tokenizer
    )
    transformers.AutoModelForSequenceClassification = SimpleNamespace(
        from_pretrained=lambda name: loaded.append(("model", name)) or model
    )
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "transformers", transformers)
    sentiment = FinBertSentiment("custom-model")
    engine = sentiment._load()
    assert engine == (torch, "cpu", tokenizer, model)
    assert model.device == "cpu"
    assert loaded == [
        ("tokenizer", "custom-model"),
        ("model", "custom-model"),
    ]


def test_lstm_sequences_short_input_and_labels():
    X, y = build_sequences(np.array([1.0, 2.0]), lookback=5)
    assert X.shape == (0, 5, 1)
    assert y.shape == (0,)
    X, y = build_sequences(np.array([10.0, 11.0, 10.0, 12.0]), lookback=2)
    assert X.shape == (2, 2, 1)
    assert y.tolist() == [0.0, 1.0]


def test_lstm_latest_sequence_includes_most_recent_close():
    closes = np.array([10.0, 12.0, 11.0, 15.0])
    window = latest_sequence(closes, lookback=3)
    assert window.shape == (1, 3, 1)
    expected = closes[-3:].astype(np.float32) / np.float32(closes[-3]) - 1.0
    assert np.allclose(window[0, :, 0], expected)
    assert np.isclose(window[0, -1, 0], 15.0 / 12.0 - 1.0)
    assert latest_sequence(closes, lookback=10).shape == (0, 10, 1)


def test_lstm_train_model_steps_with_fake_torch(monkeypatch):
    events = []

    class FakeParam:
        pass

    class FakeTensor:
        def __init__(self, data):
            self.data = data

        def to(self, device):
            self.device = device
            return self

        def reshape(self, *shape):
            return self

    class FakeLoss:
        def backward(self):
            events.append("backward")

    class FakeModel:
        def __init__(self):
            self.eval_called = False

        def to(self, device):
            events.append(("model.to", device))
            return self

        def parameters(self):
            return [FakeParam()]

        def __call__(self, features):
            return FakeLoss()

        def eval(self):
            self.eval_called = True
            events.append("eval")

    fake_model = FakeModel()
    monkeypatch.setattr(lstm_module, "build_model", lambda: fake_model)

    class FakeCriterion:
        def __call__(self, outputs, targets):
            return outputs

    class FakeOptimizer:
        def __init__(self, params, lr):
            events.append(("optimizer", lr))

        def zero_grad(self):
            events.append("zero_grad")

        def step(self):
            events.append("step")

    torch = types.ModuleType("torch")
    torch.cuda = SimpleNamespace(is_available=lambda: True)
    torch.float32 = "float32"
    torch.tensor = lambda value, dtype=None: FakeTensor(value)
    nn = types.ModuleType("torch.nn")
    nn.BCEWithLogitsLoss = FakeCriterion
    optim = types.ModuleType("torch.optim")
    optim.Adam = FakeOptimizer
    torch.nn = nn
    torch.optim = optim
    monkeypatch.setitem(sys.modules, "torch", torch)
    monkeypatch.setitem(sys.modules, "torch.nn", nn)
    monkeypatch.setitem(sys.modules, "torch.optim", optim)

    model = train_model(
        np.ones((3, 2, 1), dtype=np.float32),
        np.array([0.0, 1.0, 0.0]),
        epochs=2,
    )
    assert model is fake_model
    assert fake_model.eval_called
    assert events.count("step") == 2
    assert events.count("backward") == 2
    assert ("model.to", "cuda:0") in events


def test_random_forest_train_signal_and_client(monkeypatch):
    closes = 100 + np.sin(np.linspace(0, 8, 40)) * 4
    frame = pd.DataFrame({"Close": closes})
    monkeypatch.setattr(rf_module, "download_prices", lambda *a, **k: frame)
    trader = RandomForestTrader(["AAPL"])
    model = trader.train("AAPL")
    assert trader.models["AAPL"] is model
    assert model.predict(closes[-5:].reshape(1, -1)).shape == (1,)

    monkeypatch.setattr(rf_module, "download_prices", lambda *a, **k: frame)
    assert isinstance(trader.signal("AAPL"), bool)
    trader.models.clear()
    assert trader.signal("AAPL") is False

    calls = []
    monkeypatch.setattr(
        rf_module,
        "create_trading_client",
        lambda *, paper=True: calls.append(paper) or FakeBrokerClient(),
    )
    client = trader._trading_client()
    assert trader._trading_client() is client
    assert calls == [True]


class FakeBrokerClient:
    def __init__(self, cash="10000", position_qty="5", position_error=None):
        self.cash = cash
        self.position_qty = position_qty
        self.position_error = position_error
        self.orders = []

    def get_account(self):
        return SimpleNamespace(cash=self.cash)

    def submit_order(self, order_data):
        self.orders.append(order_data)
        return order_data

    def get_open_position(self, symbol):
        if self.position_error:
            raise self.position_error
        return SimpleNamespace(qty=self.position_qty)


def _install_alpaca_orders(monkeypatch):
    alpaca = types.ModuleType("alpaca")
    alpaca.__path__ = []
    trading = types.ModuleType("alpaca.trading")
    trading.__path__ = []
    enums = types.ModuleType("alpaca.trading.enums")
    enums.OrderSide = SimpleNamespace(BUY="BUY", SELL="SELL")
    enums.TimeInForce = SimpleNamespace(DAY="DAY")
    requests = types.ModuleType("alpaca.trading.requests")

    class FakeOrder:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

    requests.LimitOrderRequest = FakeOrder
    requests.MarketOrderRequest = FakeOrder
    for name, module in {
        "alpaca": alpaca,
        "alpaca.trading": trading,
        "alpaca.trading.enums": enums,
        "alpaca.trading.requests": requests,
    }.items():
        monkeypatch.setitem(sys.modules, name, module)


def test_random_forest_buy_and_sell(monkeypatch):
    _install_alpaca_orders(monkeypatch)
    trader = RandomForestTrader(["BRK-B"])
    client = FakeBrokerClient()
    trader._client = client
    trader._buy("BRK-B", 100.0)
    order = client.orders[0].kwargs
    assert order["symbol"] == "BRK/B"
    assert order["qty"] == 100
    assert order["side"] == "BUY"
    assert order["order_class"] == "bracket"
    assert order["limit_price"] == pytest.approx(99.5)
    assert order["take_profit"] == {"limit_price": 102.0}
    assert order["stop_loss"] == {"stop_price": 99.0}
    assert trader.positions["BRK-B"] is True

    trader._sell("BRK-B")
    sell_order = client.orders[1].kwargs
    assert sell_order["symbol"] == "BRK/B"
    assert sell_order["qty"] == 5
    assert sell_order["side"] == "SELL"
    assert trader.positions["BRK-B"] is False

    trader._client = FakeBrokerClient(position_error=RuntimeError("closed"))
    trader.positions["BRK-B"] = True
    trader._sell("BRK-B")
    assert trader.positions["BRK-B"] is False


def test_random_forest_train_all_and_run_once(monkeypatch, capsys):
    calls = []

    def fake_train(self, symbol):
        calls.append(symbol)
        if symbol == "BAD":
            raise RuntimeError("no data")
        self.models[symbol] = object()
        return self.models[symbol]

    monkeypatch.setattr(RandomForestTrader, "train", fake_train)
    trader = RandomForestTrader(["BAD", "AAPL"])
    trader.train_all()
    assert calls == ["BAD", "AAPL"]
    assert "AAPL" in trader.models

    failing = RandomForestTrader(["BAD"])
    with pytest.raises(RuntimeError, match="no symbols could be trained"):
        failing.train_all()

    trader = RandomForestTrader(["AAPL"], market_hours_only=True)
    monkeypatch.setattr(rf_module, "is_us_market_open", lambda: False)
    trader.run_once()
    assert "Market is closed" in capsys.readouterr().out

    monkeypatch.setattr(rf_module, "is_us_market_open", lambda: True)

    class PredictModel:
        def __init__(self, value):
            self.value = value

        def predict(self, window):
            return [self.value]

    frame = pd.DataFrame({"Close": np.arange(1.0, 7.0)})
    monkeypatch.setattr(rf_module, "download_prices", lambda *a, **k: frame)
    trader = RandomForestTrader(["AAPL"], market_hours_only=False)
    trader.models["AAPL"] = PredictModel(1)
    bought = []
    monkeypatch.setattr(
        trader, "_buy", lambda symbol, price: bought.append((symbol, price))
    )
    trader.run_once()
    assert bought == [("AAPL", 6.0)]
    assert trader.positions["AAPL"] is False

    trader.positions["AAPL"] = True
    sold = []
    trader.models["AAPL"] = PredictModel(0)
    monkeypatch.setattr(trader, "_sell", lambda symbol: sold.append(symbol))
    trader.run_once()
    assert sold == ["AAPL"]

    monkeypatch.setattr(trader, "train_all", lambda: calls.append("trained"))
    monkeypatch.setattr(trader, "run_once", lambda: calls.append("ran"))
    trader.run(once=True)
    assert calls[-2:] == ["trained", "ran"]
