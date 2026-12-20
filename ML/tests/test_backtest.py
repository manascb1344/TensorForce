import numpy as np
import pandas as pd

from tensorforce_ml.backtest import (
    backtest_dynamic_portfolio,
    backtest_static_portfolio,
    backtest_tpsl_portfolio,
    compute_metrics,
)


def _series(seed: int, mean: float, std: float, rows: int = 120) -> pd.Series:
    rng = np.random.default_rng(seed)
    index = pd.date_range("2024-01-01", periods=rows, freq="D")
    return pd.Series(rng.normal(mean, std, rows), index=index)


def test_compute_metrics_returns_finite_values():
    returns = _series(1, 0.001, 0.01)
    benchmark = _series(2, 0.0005, 0.008)
    metrics = compute_metrics(returns, benchmark=benchmark)
    assert metrics.beta is not None
    assert metrics.alpha is not None
    assert metrics.sharpe > 0
    assert metrics.max_drawdown >= 0
    assert metrics.value_at_risk >= 0
    assert metrics.conditional_value_at_risk >= metrics.value_at_risk
    assert 0 <= metrics.time_underwater <= 1


def test_compute_metrics_without_benchmark_leaves_beta_empty():
    metrics = compute_metrics(_series(3, 0.0, 0.01))
    assert metrics.beta is None
    assert metrics.alpha is None


def test_dynamic_backtest_matches_metrics():
    returns = _series(4, 0.001, 0.01)
    benchmark = _series(5, 0.0005, 0.008)
    result = backtest_dynamic_portfolio(returns, benchmark=benchmark)
    assert (
        result.as_dict()["sharpe"]
        == compute_metrics(returns, benchmark=benchmark).sharpe
    )


def test_static_backtest_and_risk_contribution():
    returns = pd.DataFrame(
        {"A": _series(6, 0.001, 0.01), "B": _series(7, 0.0005, 0.012)}
    )
    benchmark = _series(8, 0.0004, 0.008)
    metrics = backtest_static_portfolio(
        [0.6, 0.4],
        returns,
        benchmark=benchmark,
        risk_contribution=True,
    )
    assert metrics.risk_contribution is not None
    assert set(metrics.risk_contribution) == {"A", "B"}
    assert np.isclose(sum(metrics.risk_contribution.values()), 1.0)


def test_static_backtest_rejects_weight_mismatch():
    returns = pd.DataFrame({"A": _series(9, 0.0, 0.01), "B": _series(10, 0.0, 0.01)})
    try:
        backtest_static_portfolio([1.0], returns, benchmark=_series(11, 0.0, 0.01))
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def test_tpsl_backtest_summarises_trade_duration():
    returns = _series(12, 0.001, 0.01)
    durations = pd.Series(pd.to_timedelta(["1h", "2h", "0h"]))
    trades = pd.DataFrame({"returns": returns, "duration": durations})
    metrics = backtest_tpsl_portfolio(trades, benchmark=_series(13, 0.0, 0.008))
    assert metrics.average_trade_duration == "1H 30min"


def test_drawdown_is_measured_from_initial_capital():
    returns = pd.Series([-0.1, 0.0])
    metrics = compute_metrics(returns)
    assert np.isclose(metrics.max_drawdown, 0.1)
    assert metrics.time_underwater == 1.0


def test_dynamic_backtest_prefers_returns_column():
    returns = _series(14, 0.001, 0.01)
    frame = pd.DataFrame({"Close": returns * 1000 + 100, "returns": returns})
    benchmark = _series(15, 0.0005, 0.008)
    result = backtest_dynamic_portfolio(frame, benchmark=benchmark)
    expected = compute_metrics(returns, benchmark=benchmark)
    assert result.sharpe == expected.sharpe
