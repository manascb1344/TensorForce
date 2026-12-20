"""Portfolio performance metrics and optional charts.

The metric engine is pure pandas/numpy so it can be tested without network
access. Benchmark prices are only downloaded when a benchmark series is not
supplied by the caller.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, replace
from pathlib import Path

import numpy as np
import pandas as pd

from .config import DEFAULT_BENCHMARK


@dataclass(frozen=True)
class PortfolioMetrics:
    """Risk and return summary for a daily return series."""

    beta: float | None = None
    alpha: float | None = None
    sharpe: float = 0.0
    sortino: float = 0.0
    max_drawdown: float = 0.0
    value_at_risk: float = 0.0
    conditional_value_at_risk: float = 0.0
    time_underwater: float = 0.0
    risk_contribution: dict[str, float] | None = None
    average_trade_duration: str | None = None

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def _as_returns_series(returns: pd.Series | pd.DataFrame) -> pd.Series:
    series = returns.copy()
    if isinstance(series, pd.DataFrame):
        column = "returns" if "returns" in series.columns else series.columns[0]
        series = series[column]
    series = pd.to_numeric(series, errors="coerce").dropna().astype(float)
    if series.empty:
        raise ValueError("returns series is empty")
    return series


def _download_benchmark_returns(benchmark_symbol: str) -> pd.Series:
    from .data import download_prices

    prices = download_prices(benchmark_symbol)
    column = "Adj Close" if "Adj Close" in prices.columns else "Close"
    if column not in prices.columns:
        raise KeyError(f"benchmark {benchmark_symbol!r} has no Close/Adj Close column")
    return _as_returns_series(prices[column].pct_change())


def compute_metrics(
    returns: pd.Series | pd.DataFrame,
    *,
    benchmark: pd.Series | pd.DataFrame | None = None,
    timeframe: int = 252,
    confidence: float = 0.01,
    simulations: int = 100_000,
    seed: int = 0,
) -> PortfolioMetrics:
    """Compute annualised return, risk and drawdown metrics for daily returns."""
    portfolio = _as_returns_series(returns)
    annual_return = float(portfolio.mean() * timeframe)
    annual_volatility = float(portfolio.std() * np.sqrt(timeframe))
    sharpe = annual_return / annual_volatility if annual_volatility else 0.0

    downside = np.minimum(portfolio.to_numpy(), 0.0)
    downside_volatility = (
        float(np.sqrt(np.mean(downside**2)) * np.sqrt(timeframe))
        if len(downside) > 0
        else 0.0
    )
    sortino = annual_return / downside_volatility if downside_volatility else 0.0

    wealth = (1.0 + portfolio).cumprod()
    drawdown = wealth / wealth.cummax().clip(lower=1.0) - 1.0
    max_drawdown = float(-drawdown.min())
    time_underwater = float((drawdown < 0).mean())

    rng = np.random.default_rng(seed)
    sample = portfolio.to_numpy()
    simulated = rng.choice(sample, size=simulations, replace=True)
    cutoff = float(np.quantile(simulated, confidence))
    tail = simulated[simulated <= cutoff]
    value_at_risk = max(0.0, float(-cutoff))
    conditional_value_at_risk = (
        max(value_at_risk, float(-tail.mean())) if tail.size else value_at_risk
    )

    beta = alpha = None
    if benchmark is not None:
        bench = _as_returns_series(benchmark)
        joined = pd.concat(
            [portfolio.rename("portfolio"), bench.rename("benchmark")],
            axis=1,
        ).dropna()
        if len(joined) > 1:
            covariance = np.cov(joined["portfolio"], joined["benchmark"], ddof=1)
            bench_variance = covariance[1, 1]
            beta = float(covariance[0, 1] / bench_variance) if bench_variance else 0.0
            market_return = float(joined["benchmark"].mean() * timeframe)
            stock_return = float(joined["portfolio"].mean() * timeframe)
            alpha = stock_return - beta * market_return

    return PortfolioMetrics(
        beta=beta,
        alpha=alpha,
        sharpe=sharpe,
        sortino=sortino,
        max_drawdown=max_drawdown,
        value_at_risk=value_at_risk,
        conditional_value_at_risk=conditional_value_at_risk,
        time_underwater=time_underwater,
    )


def _plot_backtest(
    returns: pd.Series,
    benchmark: pd.Series,
    output_dir: str | Path | None = None,
) -> None:
    import matplotlib.pyplot as plt

    wealth = (1.0 + returns).cumprod()
    bench_wealth = (1.0 + benchmark.reindex(returns.index).fillna(0)).cumprod()
    drawdown = wealth / wealth.cummax().clip(lower=1.0) - 1.0
    target = Path(output_dir) if output_dir else None

    series = (("equity", wealth, bench_wealth), ("drawdown", drawdown, None))
    for name, primary, secondary in series:
        figure, axis = plt.subplots(figsize=(12, 6))
        if secondary is None:
            axis.fill_between(primary.index, primary * 100, 0)
        else:
            axis.plot(primary.index, primary, label="Strategy")
            axis.plot(secondary.index, secondary, label="Benchmark")
            axis.legend()
        axis.set_title(name)
        if target:
            target.mkdir(parents=True, exist_ok=True)
            figure.savefig(target / f"{name}.svg")
        else:
            plt.show()
        plt.close(figure)


def _resolve_benchmark(
    benchmark: pd.Series | pd.DataFrame | None, ben: str
) -> pd.Series | pd.DataFrame:
    return benchmark if benchmark is not None else _download_benchmark_returns(ben)


def backtest_static_portfolio(
    weights: np.ndarray | list[float],
    returns: pd.DataFrame,
    *,
    benchmark: pd.Series | pd.DataFrame | None = None,
    ben: str = DEFAULT_BENCHMARK,
    timeframe: int = 252,
    risk_contribution: bool = False,
    plot: bool = False,
    output_dir: str | Path | None = None,
) -> PortfolioMetrics:
    """Backtest fixed asset weights against a benchmark."""
    frame = returns if isinstance(returns, pd.DataFrame) else pd.DataFrame(returns)
    weight_array = np.asarray(weights, dtype=float).reshape(-1)
    if frame.shape[1] != len(weight_array):
        raise ValueError("weights length must match number of return columns")
    portfolio = frame.mul(weight_array, axis=1).sum(axis=1)
    bench = _resolve_benchmark(benchmark, ben)
    metrics = compute_metrics(portfolio, benchmark=bench, timeframe=timeframe)

    contributions = None
    if risk_contribution:
        portfolio_variance = float(portfolio.var(ddof=1)) if len(portfolio) > 1 else 0.0
        raw = []
        for column in frame.columns:
            joined = pd.concat(
                [frame[column].rename("asset"), portfolio.rename("portfolio")],
                axis=1,
            ).dropna()
            if len(joined) > 1 and portfolio_variance:
                covariance = np.cov(joined["asset"], joined["portfolio"], ddof=1)
                raw.append(
                    weight_array[len(raw)] * covariance[0, 1] / portfolio_variance
                )
            else:
                raw.append(0.0)
        contributions = {
            str(column): float(value) for column, value in zip(frame.columns, raw)
        }
        metrics = replace(metrics, risk_contribution=contributions)

    if plot:
        _plot_backtest(portfolio, _as_returns_series(bench), output_dir)
    return metrics


def backtest_dynamic_portfolio(
    returns: pd.Series | pd.DataFrame,
    *,
    benchmark: pd.Series | pd.DataFrame | None = None,
    ben: str = DEFAULT_BENCHMARK,
    timeframe: int = 252,
    plot: bool = False,
    output_dir: str | Path | None = None,
) -> PortfolioMetrics:
    """Backtest a time-varying strategy return series against a benchmark."""
    portfolio = _as_returns_series(returns)
    bench = _resolve_benchmark(benchmark, ben)
    metrics = compute_metrics(portfolio, benchmark=bench, timeframe=timeframe)
    if plot:
        _plot_backtest(portfolio, _as_returns_series(bench), output_dir)
    return metrics


def backtest_tpsl_portfolio(
    trades: pd.DataFrame,
    *,
    benchmark: pd.Series | pd.DataFrame | None = None,
    ben: str = DEFAULT_BENCHMARK,
    timeframe: int = 252,
    plot: bool = False,
    output_dir: str | Path | None = None,
) -> PortfolioMetrics:
    """Backtest a take-profit/stop-loss trade log with a duration column."""
    portfolio = _as_returns_series(trades["returns"])
    bench = _resolve_benchmark(benchmark, ben)
    metrics = compute_metrics(portfolio, benchmark=bench, timeframe=timeframe)

    average_duration = None
    if "duration" in trades:
        durations = trades["duration"].dropna()
        nonzero = durations[durations != pd.Timedelta(0)]
        if not nonzero.empty:
            seconds = round(nonzero.mean().total_seconds())
            average_duration = f"{seconds // 3600}H {(seconds % 3600) // 60}min"
    metrics = replace(metrics, average_trade_duration=average_duration)
    if plot:
        _plot_backtest(portfolio, _as_returns_series(bench), output_dir)
    return metrics
