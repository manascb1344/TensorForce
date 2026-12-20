"""Random-forest intraday strategy over 5-minute closes."""

from __future__ import annotations

import time
from collections.abc import Iterable

import numpy as np

from ..data import download_prices
from .alpaca import create_trading_client, is_us_market_open


class RandomForestTrader:
    """Train one RF classifier per symbol and trade the latest 5-bar window."""

    def __init__(
        self,
        symbols: Iterable[str],
        *,
        paper: bool = True,
        lookback: int = 5,
        sleep_seconds: int = 10,
        market_hours_only: bool = True,
        train_start: str = "2024-01-01",
    ):
        self.symbols = [
            str(symbol).strip().upper() for symbol in symbols if str(symbol).strip()
        ]
        self.paper = paper
        self.lookback = lookback
        self.sleep_seconds = sleep_seconds
        self.market_hours_only = market_hours_only
        self.train_start = train_start
        self.models: dict[str, object] = {}
        self.positions: dict[str, bool] = {symbol: False for symbol in self.symbols}
        self._client = None

    @staticmethod
    def build_features(
        closes: np.ndarray, lookback: int = 5
    ) -> tuple[np.ndarray, np.ndarray]:
        """Build chronological windows and next-bar-up labels."""
        values = np.asarray(closes, dtype=float).reshape(-1)
        if len(values) <= lookback:
            raise ValueError("not enough closes to build features")
        windows = np.array(
            [values[i - lookback : i] for i in range(lookback, len(values))]
        )
        labels = np.array(
            [
                1 if values[i] > values[i - lookback : i].mean() else 0
                for i in range(lookback, len(values))
            ]
        )
        return windows, labels

    def train(self, symbol: str) -> object:
        from sklearn.ensemble import RandomForestClassifier

        frame = download_prices(symbol, start=self.train_start, interval="5m")
        windows, labels = self.build_features(frame["Close"].to_numpy(), self.lookback)
        model = RandomForestClassifier()
        model.fit(windows, labels)
        self.models[symbol] = model
        return model

    def train_all(self) -> None:
        for symbol in self.symbols:
            try:
                self.train(symbol)
            except Exception as error:  # noqa: BLE001 - keep other symbols alive
                print(f"Could not train {symbol}: {error}")
        if not self.models:
            raise RuntimeError("no symbols could be trained")

    def signal(self, symbol: str) -> bool:
        model = self.models.get(symbol)
        if model is None:
            return False
        frame = download_prices(symbol, period="1d", interval="5m")
        closes = frame["Close"].to_numpy()
        if len(closes) < self.lookback:
            return False
        window = closes[-self.lookback :].reshape(1, -1)
        return bool(model.predict(window)[0] == 1)

    def _trading_client(self):
        if self._client is None:
            self._client = create_trading_client(paper=self.paper)
        return self._client

    def _buy(self, symbol: str, price: float) -> None:
        from alpaca.trading.enums import OrderSide, TimeInForce
        from alpaca.trading.requests import LimitOrderRequest

        limit_price = float(price) - 0.5
        take_profit = round(price * 1.02, 2)
        stop_loss = round(price * 0.99, 2)
        loss_per_share = max(price - stop_loss, 0.01)
        cash = float(self._trading_client().get_account().cash)
        qty = int(min(100, (cash / 100) / loss_per_share))
        if qty <= 0:
            return
        order = LimitOrderRequest(
            symbol=symbol.replace("-", "/"),
            qty=qty,
            side=OrderSide.BUY,
            order_class="bracket",
            limit_price=limit_price,
            stop_loss={"stop_price": stop_loss},
            take_profit={"limit_price": take_profit},
            time_in_force=TimeInForce.DAY,
        )
        self._trading_client().submit_order(order_data=order)
        self.positions[symbol] = True

    def _sell(self, symbol: str) -> None:
        from alpaca.trading.enums import OrderSide, TimeInForce
        from alpaca.trading.requests import MarketOrderRequest

        symbol_alpaca = symbol.replace("-", "/")
        try:
            position = self._trading_client().get_open_position(symbol_alpaca)
        except Exception:  # noqa: BLE001 - bracket may have already exited
            self.positions[symbol] = False
            return
        qty = int(float(position.qty))
        if qty <= 0:
            self.positions[symbol] = False
            return
        order = MarketOrderRequest(
            symbol=symbol_alpaca,
            qty=qty,
            side=OrderSide.SELL,
            time_in_force=TimeInForce.DAY,
        )
        self._trading_client().submit_order(order_data=order)
        self.positions[symbol] = False

    def run_once(self) -> None:
        if self.market_hours_only and not is_us_market_open():
            print("Market is closed; skipping cycle")
            return
        for symbol in self.symbols:
            try:
                frame = download_prices(symbol, period="1d", interval="5m")
                closes = frame["Close"].to_numpy()
                if len(closes) < self.lookback:
                    continue
                model = self.models.get(symbol)
                if model is None:
                    continue
                latest_price = float(closes[-1])
                window = closes[-self.lookback :].reshape(1, -1)
                bullish = bool(model.predict(window)[0] == 1)
                if bullish and not self.positions[symbol]:
                    self._buy(symbol, latest_price)
                elif not bullish and self.positions[symbol]:
                    self._sell(symbol)
            except Exception as error:  # noqa: BLE001 - keep loop running
                print(f"{symbol}: {error}")

    def run(self, *, once: bool = False) -> None:
        self.train_all()
        while True:
            self.run_once()
            if once:
                return
            time.sleep(self.sleep_seconds)
