"""Command-line entry point for training and running ML components."""

from __future__ import annotations

import argparse
from pathlib import Path

from .config import (
    DATA_DIR,
    load_dotenv_if_available,
    models_dir,
)


def _parse_symbols(value: str) -> list[str]:
    return [symbol.strip().upper() for symbol in value.split(",") if symbol.strip()]


def _symbols_from_file(source: Path, suffix: str = ".NS") -> list[str]:
    import pandas as pd

    frame = pd.read_csv(source)
    column = "Symbol" if "Symbol" in frame.columns else frame.columns[0]
    symbols = []
    for raw in frame[column].astype(str):
        symbol = raw.strip()
        if not symbol:
            continue
        if suffix and not symbol.endswith(suffix) and "." not in symbol:
            symbol = f"{symbol}{suffix}"
        symbols.append(symbol)
    return symbols


def _command_train(args: argparse.Namespace) -> None:
    from .models import append_checkpoint, load_checkpoint, train_symbol

    if args.symbols:
        symbols = _parse_symbols(args.symbols)
    else:
        symbols = _symbols_from_file(Path(args.symbols_file))
    models_dir = Path(args.models_dir)
    models_dir.mkdir(parents=True, exist_ok=True)
    checkpoint = (
        Path(args.checkpoint) if args.checkpoint else models_dir / "checkpoint.txt"
    )
    processed = load_checkpoint(checkpoint)
    trained = 0
    failed = 0
    for symbol in symbols:
        if symbol in processed:
            continue
        try:
            model = train_symbol(
                symbol,
                models_dir,
                epochs=args.epochs,
                batch_size=args.batch_size,
                verbose=args.verbose,
            )
            append_checkpoint(checkpoint, symbol)
            trained += 1
            metrics = (getattr(model, "metadata", None) or {}).get("metrics", {})
            accuracy = metrics.get("accuracy")
            baseline = metrics.get("baseline_accuracy")
            if accuracy is not None and baseline is not None:
                print(
                    f"Trained {symbol}: accuracy={accuracy:.4f} baseline={baseline:.4f}"
                )
            else:
                print(f"Trained {symbol}")
        except Exception as error:  # noqa: BLE001 - continue batch
            failed += 1
            print(f"Error processing {symbol}: {error}")
    if failed and not trained:
        raise SystemExit(1)
    print(f"Models saved to {models_dir}")


def _command_serve_predict(args: argparse.Namespace) -> None:
    from .services.prediction import serve

    serve(args.models_dir, enable_trading=args.enable_trading)


def _command_serve_sentiment(_: argparse.Namespace) -> None:
    from .services.sentiment import serve

    serve()


def _command_trade_rf(args: argparse.Namespace) -> None:
    from .trading.rf_trader import RandomForestTrader

    if args.symbols:
        symbols = _parse_symbols(args.symbols)
    else:
        symbols_file = DATA_DIR / "sp500_symbols.txt"
        symbols = (
            [
                line.strip()
                for line in symbols_file.read_text(encoding="utf-8").splitlines()
                if line.strip() and not line.startswith("#")
            ]
            if symbols_file.exists()
            else ["SPY"]
        )
    RandomForestTrader(
        symbols,
        paper=not args.live,
        sleep_seconds=args.sleep,
        market_hours_only=not args.ignore_market_hours,
    ).run(once=args.once)


def _command_trade_sentiment(_: argparse.Namespace) -> None:
    from .trading.strategies import run_buyer_strategies

    run_buyer_strategies()


def _command_backtest_lstm(args: argparse.Namespace) -> None:
    from .trading.strategies import run_lstm_backtest

    run_lstm_backtest(args.symbol, args.start, args.end)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m tensorforce_ml",
        description="TensorForce ML training, serving and trading tools.",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    train = subparsers.add_parser("train", help="Train one direction model per symbol.")
    train.add_argument("--symbols", help="Comma-separated symbols (overrides file).")
    train.add_argument(
        "--symbols-file",
        default=str(DATA_DIR / "nifty500.csv"),
        help="CSV with a Symbol column.",
    )
    train.add_argument("--models-dir", default=str(models_dir()))
    train.add_argument("--checkpoint", default=None)
    train.add_argument("--epochs", type=int, default=15)
    train.add_argument("--batch-size", type=int, default=150)
    train.add_argument("--verbose", type=int, default=0)
    train.set_defaults(handler=_command_train)

    predict = subparsers.add_parser(
        "serve-predict", help="Serve prediction and signal endpoints."
    )
    predict.add_argument("--models-dir", default=str(models_dir()))
    predict.add_argument("--enable-trading", action="store_true")
    predict.set_defaults(handler=_command_serve_predict)

    sentiment = subparsers.add_parser(
        "serve-sentiment", help="Serve the news sentiment endpoint."
    )
    sentiment.set_defaults(handler=_command_serve_sentiment)

    rf = subparsers.add_parser(
        "trade-rf", help="Run the intraday random-forest trader."
    )
    rf.add_argument("--symbols", help="Comma-separated symbols.")
    rf.add_argument("--live", action="store_true", help="Use live (not paper) account.")
    rf.add_argument("--once", action="store_true", help="Run a single cycle.")
    rf.add_argument("--sleep", type=int, default=10)
    rf.add_argument("--ignore-market-hours", action="store_true")
    rf.set_defaults(handler=_command_trade_rf)

    bot = subparsers.add_parser(
        "trade-sentiment",
        help="Start buyer FinBERT strategies using backend-resolved credentials.",
    )
    bot.set_defaults(handler=_command_trade_sentiment)

    lstm = subparsers.add_parser(
        "backtest-lstm", help="Backtest the PyTorch LSTM strategy."
    )
    lstm.add_argument("--symbol", default="AAPL")
    lstm.add_argument("--start", default="2020-01-01")
    lstm.add_argument("--end", default="2023-12-31")
    lstm.set_defaults(handler=_command_backtest_lstm)

    return parser


def main(argv: list[str] | None = None) -> None:
    load_dotenv_if_available()
    parser = build_parser()
    args = parser.parse_args(argv)
    args.handler(args)


if __name__ == "__main__":
    main()
