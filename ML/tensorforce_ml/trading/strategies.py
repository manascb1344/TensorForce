"""Lumibot strategies for the FinBERT sentiment and PyTorch LSTM experiments.

These modules depend on optional heavy extras (lumibot, alpaca-trade-api,
transformers, torch, pymongo) and are only imported from the CLI commands that
need them.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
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


def load_buyer_credentials(model_id: int) -> tuple[list[dict], list[dict]]:
    """Resolve buyer Alpaca credentials through the authenticated backend.

    The ML process never reads encrypted or plaintext buyer secrets from
    MongoDB. It presents ``ML_SERVICE_TOKEN`` to the backend resolver, which
    owns the encryption key and returns decrypted credentials for resolvable
    buyers only.
    """
    token = env("ML_SERVICE_TOKEN")
    if not token:
        raise RuntimeError("ML_SERVICE_TOKEN is required to resolve buyer credentials")
    base_url = env("BACKEND_BASE_URL", "http://127.0.0.1:5000").rstrip("/")
    timeout_text = env("BACKEND_TIMEOUT_SECONDS", "10")
    try:
        timeout = float(timeout_text)
    except (TypeError, ValueError):
        timeout = 10.0
    request = urllib.request.Request(
        f"{base_url}/api/internal/buyer-credentials/{int(model_id)}",
        headers={
            "X-ML-Service-Token": token,
            "Accept": "application/json",
        },
        method="GET",
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as error:
        raise RuntimeError(
            f"Backend buyer credential resolver failed with HTTP {error.code}"
        ) from error
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
        raise RuntimeError(
            f"Backend buyer credential resolver failed: {error}"
        ) from error
    if not isinstance(payload, dict):
        raise RuntimeError("Backend buyer credential response malformed")
    buyers = payload.get("buyers")
    unresolved = payload.get("unresolved", [])
    if not isinstance(buyers, list) or not isinstance(unresolved, list):
        raise RuntimeError("Backend buyer credential response malformed")
    resolved: list[dict] = []
    for buyer in buyers:
        if (
            not isinstance(buyer, dict)
            or not isinstance(buyer.get("apiKey"), str)
            or not isinstance(buyer.get("apiSecretKey"), str)
        ):
            raise RuntimeError("Backend buyer credential response malformed")
        resolved.append(buyer)
    return resolved, unresolved


def run_buyer_strategies() -> None:
    """Run the sentiment strategy for every resolvable buyer from the backend."""
    load_dotenv_if_available()
    import multiprocessing

    model_id = int(env("MODEL_ID", "1"))
    buyers, unresolved = load_buyer_credentials(model_id)
    if unresolved:
        print(
            f"Skipping {len(unresolved)} buyer(s) without resolvable Alpaca credentials"
        )
    if not buyers:
        if unresolved:
            raise SystemExit(
                "No buyer credentials could be resolved; check the backend "
                "resolver, ML_SERVICE_TOKEN and migration state"
            )
        print("No buyer strategies configured")
        return

    context = multiprocessing.get_context("spawn")
    processes = []
    for buyer in buyers:
        process = context.Process(
            target=_run_single_buyer,
            args=(
                buyer["apiKey"],
                buyer["apiSecretKey"],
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
