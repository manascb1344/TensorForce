"""Alpaca broker helpers shared by the API and live strategies."""

from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

from ..config import AlpacaCredentials

NEW_YORK = ZoneInfo("America/New_York")
MARKET_OPEN = time(9, 30)
MARKET_CLOSE = time(16, 0)


def is_us_market_open(now: datetime | None = None) -> bool:
    """Return whether the US regular session is open at ``now``."""
    current = now or datetime.now(NEW_YORK)
    if current.tzinfo is None:
        current = current.replace(tzinfo=NEW_YORK)
    else:
        current = current.astimezone(NEW_YORK)
    if current.weekday() >= 5:
        return False
    return MARKET_OPEN <= current.time() < MARKET_CLOSE


def create_trading_client(*, paper: bool = True):
    """Create an alpaca-py trading client from environment credentials."""
    api_key, api_secret = AlpacaCredentials.from_env().require()
    from alpaca.trading.client import TradingClient

    return TradingClient(api_key, api_secret, paper=paper)


def submit_market_order(
    symbol: str,
    side: str,
    *,
    qty: int = 1,
    paper: bool = True,
):
    """Submit a simple day market order through alpaca-py."""
    from alpaca.trading.enums import OrderSide, TimeInForce
    from alpaca.trading.requests import MarketOrderRequest

    order_side = OrderSide.BUY if side.lower() == "buy" else OrderSide.SELL
    request = MarketOrderRequest(
        symbol=symbol,
        qty=int(qty),
        side=order_side,
        time_in_force=TimeInForce.DAY,
    )
    return create_trading_client(paper=paper).submit_order(order_data=request)
