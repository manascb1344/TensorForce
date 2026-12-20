"""Lumibot strategies for the FinBERT sentiment and PyTorch LSTM experiments.

These modules depend on optional heavy extras (lumibot, alpaca-trade-api,
transformers, torch, pymongo) and are only imported from the CLI commands that
need them.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import numpy as np
import pandas as pd

from ..config import AlpacaCredentials, env, load_dotenv_if_available
from ..data import download_prices
from .finbert import FinBertSentiment
from .lstm import LOOKBACK, build_sequences, latest_sequence, train_model


def _build_sentiment_strategy():
    from alpaca_trade_api import REST
    from lumibot.strategies.strategy import Strategy

    class SentimentTrader(Strategy):
        """FinBERT news strategy trading SPY on strong positive/negative news."""

        def initialize(
            self,
            symbol: str = "SPY",
            cash_at_risk: float = 0.5,
            api_key: str | None = None,
            api_secret: str | None = None,
        ):
            credentials = AlpacaCredentials.from_env()
            if api_key and api_secret:
                resolved_key, resolved_secret = api_key, api_secret
            else:
                resolved_key, resolved_secret = credentials.require()
            self.symbol = symbol
            self.sleeptime = "24H"
            self.last_trade = None
            self.cash_at_risk = cash_at_risk
            self.api = REST(
                base_url=credentials.base_url,
                key_id=resolved_key,
                secret_key=resolved_secret,
            )
            self.sentiment = FinBertSentiment()

        def position_sizing(self):
            cash = self.get_cash()
            last_price = self.get_last_price(self.symbol)
            if not last_price or last_price <= 0:
                return cash, 0.0, 0.0
            quantity = round(cash * self.cash_at_risk / last_price, 0)
            return cash, last_price, quantity

        def get_dates(self):
            today = self.get_datetime()
            three_days_prior = today - timedelta(days=3)
            return (
                today.strftime("%Y-%m-%d"),
                three_days_prior.strftime("%Y-%m-%d"),
            )

        def get_sentiment(self):
            today, three_days_prior = self.get_dates()
            news = self.api.get_news(
                symbol=self.symbol, start=three_days_prior, end=today
            )
            headlines = []
            for event in news or []:
                headline = getattr(event, "headline", None)
                if headline is None:
                    raw = getattr(event, "_raw", {}) or {}
                    headline = raw.get("headline")
                if headline:
                    headlines.append(headline)
            return self.sentiment.estimate(headlines)

        def on_trading_iteration(self):
            cash, last_price, quantity = self.position_sizing()
            probability, sentiment = self.get_sentiment()
            if last_price <= 0 or quantity <= 0:
                return

            if cash > last_price:
                if sentiment == "positive" and probability > 0.999:
                    if self.last_trade == "sell":
                        self.sell_all()
                    order = self.create_order(
                        self.symbol,
                        quantity,
                        "buy",
                        type="bracket",
                        take_profit_price=last_price * 1.20,
                        stop_loss_price=last_price * 0.95,
                    )
                    self.submit_order(order)
                    self.last_trade = "buy"
                elif sentiment == "negative" and probability > 0.999:
                    if self.last_trade == "buy":
                        self.sell_all()
                    order = self.create_order(
                        self.symbol,
                        quantity,
                        "sell",
                        type="bracket",
                        take_profit_price=last_price * 0.8,
                        stop_loss_price=last_price * 1.05,
                    )
                    self.submit_order(order)
                    self.last_trade = "sell"

    return SentimentTrader


def _run_single_buyer(api_key: str, api_secret: str, symbol: str) -> None:
    """Run one buyer strategy in this process (Lumibot requires one per Trader)."""
    from lumibot.brokers import Alpaca
    from lumibot.traders import Trader

    strategy_class = _build_sentiment_strategy()
    broker = Alpaca({"API_KEY": api_key, "API_SECRET": api_secret, "PAPER": True})
    strategy = strategy_class(
        name="mlstrat",
        broker=broker,
        parameters={
            "symbol": symbol,
            "cash_at_risk": 0.5,
            "api_key": api_key,
            "api_secret": api_secret,
        },
    )
    trader = Trader()
    trader.add_strategy(strategy)
    trader.run_all()


def run_buyer_strategies() -> None:
    """Run the sentiment strategy for every buyer entry in MongoDB."""
    load_dotenv_if_available()
    import multiprocessing
    import pymongo

    mongo_uri = env("MONGODB_URI")
    if not mongo_uri:
        raise SystemExit("MONGODB_URI is required to load buyer strategies")
    client = pymongo.MongoClient(mongo_uri)
    database = env("MODELS_DB_NAME", "models")
    collection = env("MODELS_COLLECTION", "modeldetails")
    document = client[database][collection].find_one(
        {"model_id": int(env("MODEL_ID", "1"))}
    )
    buyers = (document or {}).get("buyers") or []
    if not buyers:
        print("No buyer strategies configured")
        return

    context = multiprocessing.get_context("spawn")
    processes = []
    for keys in buyers:
        process = context.Process(
            target=_run_single_buyer,
            args=(
                keys["apiKey"],
                keys["apiSecretKey"],
                env("SENTIMENT_SYMBOL", "SPY"),
            ),
        )
        process.start()
        processes.append(process)
    try:
        for process in processes:
            process.join()
    except KeyboardInterrupt:
        for process in processes:
            process.terminate()
        for process in processes:
            process.join()


def _build_lstm_strategy():
    from lumibot.strategies.strategy import Strategy

    class LSTMTrader(Strategy):
        """Experimental PyTorch LSTM paper-trading strategy."""

        def initialize(
            self,
            symbol: str = "SPY",
            lookback_window: int = LOOKBACK,
            cash_at_risk: float = 0.5,
        ):
            self.symbol = symbol
            self.sleeptime = "12H"
            self.lookback_window = lookback_window
            self.cash_at_risk = cash_at_risk
            self.last_trade = None

        def on_trading_iteration(self):
            start = (datetime.now() - timedelta(days=365)).strftime("%Y-%m-%d")
            frame = download_prices(self.symbol, start=start)
            if frame.empty:
                return
            closes = frame["Close"].to_numpy()
            X, y = build_sequences(closes, self.lookback_window)
            if len(X) < 10:
                return
            split = int(0.8 * len(X))
            if split < 1 or split >= len(X):
                return
            model = train_model(X[:split], y[:split])
            import torch

            device = next(model.parameters()).device
            input_tensor = torch.tensor(
                latest_sequence(closes, self.lookback_window), dtype=torch.float32
            ).to(device)
            with torch.no_grad():
                logit = float(model(input_tensor).item())
            probability = 1.0 / (1.0 + np.exp(-logit))

            cash = self.get_cash()
            last_price = self.get_last_price(self.symbol)
            if not last_price or last_price <= 0:
                return
            quantity = round(cash * self.cash_at_risk / last_price, 0)
            if quantity <= 0:
                return
            if probability > 0.5 and self.last_trade != "buy":
                self.submit_order(self.create_order(self.symbol, quantity, "buy"))
                self.last_trade = "buy"
            elif probability <= 0.5 and self.last_trade != "sell":
                self.submit_order(self.create_order(self.symbol, quantity, "sell"))
                self.last_trade = "sell"

    return LSTMTrader


def run_lstm_backtest(
    symbol: str = "AAPL",
    start: str = "2020-01-01",
    end: str = "2023-12-31",
) -> None:
    """Backtest the LSTM strategy on Yahoo Finance history."""
    from lumibot.backtesting import YahooDataBacktesting

    strategy_class = _build_lstm_strategy()
    strategy_class.backtest(
        YahooDataBacktesting,
        pd.Timestamp(start),
        pd.Timestamp(end),
        name="LSTM Trading Strategy",
        parameters={
            "symbol": symbol,
            "lookback_window": LOOKBACK,
            "cash_at_risk": 0.5,
        },
    )
