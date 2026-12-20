from pathlib import Path
from types import SimpleNamespace

import pandas as pd
import pytest

import tensorforce_ml.__main__ as main_module
import tensorforce_ml.models as models_module
import tensorforce_ml.services.prediction as prediction_module
import tensorforce_ml.services.sentiment as sentiment_module
import tensorforce_ml.trading.rf_trader as rf_module
import tensorforce_ml.trading.strategies as strategies_module


def test_parse_symbols_and_symbols_from_file(tmp_path):
    assert main_module._parse_symbols(" aapl, , msft ") == ["AAPL", "MSFT"]

    source = tmp_path / "symbols.csv"
    pd.DataFrame({"Symbol": ["ABC", "XYZ.NS", "M&M"]}).to_csv(source, index=False)
    assert main_module._symbols_from_file(source) == ["ABC.NS", "XYZ.NS", "M&M.NS"]
    assert main_module._symbols_from_file(source, suffix="") == ["ABC", "XYZ.NS", "M&M"]

    other = tmp_path / "other.csv"
    pd.DataFrame({"Ticker": ["INFY"]}).to_csv(other, index=False)
    assert main_module._symbols_from_file(other) == ["INFY.NS"]


def test_build_parser_defaults_and_commands():
    parser = main_module.build_parser()
    train = parser.parse_args(["train"])
    assert train.command == "train"
    assert train.epochs == 15
    assert train.batch_size == 150
    assert train.handler is main_module._command_train

    assert (
        parser.parse_args(["serve-predict"]).handler
        is main_module._command_serve_predict
    )
    assert (
        parser.parse_args(["serve-sentiment"]).handler
        is main_module._command_serve_sentiment
    )
    assert (
        parser.parse_args(["trade-sentiment"]).handler
        is main_module._command_trade_sentiment
    )
    backtest = parser.parse_args(["backtest-lstm"])
    assert backtest.symbol == "AAPL"
    assert backtest.handler is main_module._command_backtest_lstm


def test_command_train_saves_and_prints_metrics(monkeypatch, tmp_path, capsys):
    appended = []
    monkeypatch.setattr(models_module, "load_checkpoint", lambda path: set())
    monkeypatch.setattr(
        models_module,
        "append_checkpoint",
        lambda path, symbol: appended.append((Path(path), symbol)),
    )
    monkeypatch.setattr(
        models_module,
        "train_symbol",
        lambda symbol, models_dir, **kwargs: SimpleNamespace(
            metadata={"metrics": {"accuracy": 0.6, "baseline_accuracy": 0.5}}
        ),
    )
    checkpoint = tmp_path / "checkpoint.txt"
    args = SimpleNamespace(
        symbols="aapl",
        symbols_file=str(tmp_path / "unused.csv"),
        models_dir=str(tmp_path / "models"),
        checkpoint=str(checkpoint),
        epochs=2,
        batch_size=10,
        verbose=0,
    )
    main_module._command_train(args)
    out = capsys.readouterr().out
    assert "Trained AAPL: accuracy=0.6000 baseline=0.5000" in out
    assert appended == [(checkpoint, "AAPL")]


def test_command_train_skips_checkpoint_and_exits_on_all_failures(
    monkeypatch, tmp_path, capsys
):
    monkeypatch.setattr(models_module, "load_checkpoint", lambda path: {"AAPL"})
    monkeypatch.setattr(models_module, "append_checkpoint", lambda *a: None)
    attempted = []

    def fake_train(symbol, models_dir, **kwargs):
        attempted.append(symbol)
        raise RuntimeError("boom")

    monkeypatch.setattr(models_module, "train_symbol", fake_train)
    args = SimpleNamespace(
        symbols="AAPL,BAD",
        symbols_file=str(tmp_path / "unused.csv"),
        models_dir=str(tmp_path / "models"),
        checkpoint=None,
        epochs=1,
        batch_size=1,
        verbose=0,
    )
    with pytest.raises(SystemExit) as exc:
        main_module._command_train(args)
    assert exc.value.code == 1
    assert attempted == ["BAD"]
    assert "Error processing BAD: boom" in capsys.readouterr().out


def test_command_train_continues_after_one_failure(monkeypatch, tmp_path, capsys):
    monkeypatch.setattr(models_module, "load_checkpoint", lambda path: set())
    appended = []
    monkeypatch.setattr(
        models_module, "append_checkpoint", lambda path, symbol: appended.append(symbol)
    )

    def fake_train(symbol, models_dir, **kwargs):
        if symbol == "BAD":
            raise RuntimeError("boom")
        return SimpleNamespace(metadata=None)

    monkeypatch.setattr(models_module, "train_symbol", fake_train)
    args = SimpleNamespace(
        symbols="BAD,GOOD",
        symbols_file=str(tmp_path / "unused.csv"),
        models_dir=str(tmp_path / "models"),
        checkpoint=None,
        epochs=1,
        batch_size=1,
        verbose=0,
    )
    main_module._command_train(args)
    assert appended == ["GOOD"]
    out = capsys.readouterr().out
    assert "Trained GOOD" in out
    assert "Error processing BAD" in out


def test_command_serve_handlers(monkeypatch, tmp_path):
    calls = []
    monkeypatch.setattr(
        prediction_module,
        "serve",
        lambda models_dir, *, enable_trading: calls.append(
            ("predict", models_dir, enable_trading)
        ),
    )
    monkeypatch.setattr(sentiment_module, "serve", lambda: calls.append(("sentiment",)))
    main_module._command_serve_predict(
        SimpleNamespace(models_dir=str(tmp_path), enable_trading=True)
    )
    main_module._command_serve_sentiment(SimpleNamespace())
    assert calls == [("predict", str(tmp_path), True), ("sentiment",)]


def test_command_trade_rf(monkeypatch, tmp_path):
    instances = []

    class FakeTrader:
        def __init__(self, symbols, **kwargs):
            self.symbols = symbols
            self.kwargs = kwargs
            self.run_calls = []
            instances.append(self)

        def run(self, once=False):
            self.run_calls.append(once)

    monkeypatch.setattr(rf_module, "RandomForestTrader", FakeTrader)
    main_module._command_trade_rf(
        SimpleNamespace(
            symbols="aapl,msft",
            live=False,
            sleep=5,
            ignore_market_hours=False,
            once=True,
        )
    )
    assert instances[0].symbols == ["AAPL", "MSFT"]
    assert instances[0].kwargs == {
        "paper": True,
        "sleep_seconds": 5,
        "market_hours_only": True,
    }
    assert instances[0].run_calls == [True]

    empty_dir = tmp_path / "data"
    empty_dir.mkdir()
    monkeypatch.setattr(main_module, "DATA_DIR", empty_dir)
    main_module._command_trade_rf(
        SimpleNamespace(
            symbols=None,
            live=True,
            sleep=1,
            ignore_market_hours=True,
            once=False,
        )
    )
    assert instances[1].symbols == ["SPY"]
    assert instances[1].kwargs["paper"] is False


def test_other_command_handlers(monkeypatch):
    calls = []
    monkeypatch.setattr(
        strategies_module,
        "run_buyer_strategies",
        lambda: calls.append(("buyers",)),
    )
    monkeypatch.setattr(
        strategies_module,
        "run_lstm_backtest",
        lambda symbol, start, end: calls.append(("lstm", symbol, start, end)),
    )
    main_module._command_trade_sentiment(SimpleNamespace())
    main_module._command_backtest_lstm(
        SimpleNamespace(symbol="MSFT", start="2020-01-01", end="2021-01-01")
    )
    assert calls == [
        ("buyers",),
        ("lstm", "MSFT", "2020-01-01", "2021-01-01"),
    ]


def test_main_dispatches_and_loads_dotenv(monkeypatch):
    calls = []
    monkeypatch.setattr(
        main_module, "load_dotenv_if_available", lambda: calls.append("dotenv")
    )
    monkeypatch.setattr(
        main_module,
        "_command_serve_sentiment",
        lambda args: calls.append(("serve-sentiment",)),
    )
    main_module.main(["serve-sentiment"])
    assert calls == ["dotenv", ("serve-sentiment",)]
