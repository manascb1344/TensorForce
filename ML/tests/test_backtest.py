import sys
import types

import numpy as np
import pandas as pd
import pytest

import tensorforce_ml.backtest as backtest_module
from tensorforce_ml.backtest import (
    _as_returns_series,
    _download_benchmark_returns,
    _plot_backtest,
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


def test_compute_metrics_rejects_empty_returns():
    with pytest.raises(ValueError, match="empty"):
        compute_metrics(pd.Series(dtype=float))


def test_compute_metrics_handles_zero_volatility():
    metrics = compute_metrics(pd.Series([0.0, 0.0, 0.0]))
    assert metrics.sharpe == 0.0
    assert metrics.sortino == 0.0
    assert metrics.max_drawdown == 0.0
    assert metrics.time_underwater == 0.0


def test_download_benchmark_returns_uses_available_price_column(monkeypatch):
    import tensorforce_ml.data as data_module

    index = pd.date_range("2024-01-01", periods=4, freq="D")
    monkeypatch.setattr(
        data_module,
        "download_prices",
        lambda symbol: pd.DataFrame({"Close": [10.0, 11.0, 12.0]}, index=index[:3]),
    )
    returns = _download_benchmark_returns("^NSEI")
    assert len(returns) == 2
    assert np.isclose(returns.iloc[0], 0.1)

    monkeypatch.setattr(
        data_module,
        "download_prices",
        lambda symbol: pd.DataFrame({"Open": [10.0, 11.0]}),
    )
    with pytest.raises(KeyError, match="no Close"):
        _download_benchmark_returns("^NSEI")


def test_dynamic_backtest_can_plot_without_matplotlib(monkeypatch, tmp_path):
    plotted = []
    monkeypatch.setattr(
        backtest_module,
        "_plot_backtest",
        lambda returns, benchmark, output_dir=None: plotted.append(output_dir),
    )
    returns = _series(16, 0.001, 0.01)
    benchmark = _series(17, 0.0005, 0.008)
    backtest_dynamic_portfolio(
        returns, benchmark=benchmark, plot=True, output_dir=tmp_path
    )
    assert plotted == [tmp_path]


def test_plot_backtest_writes_svg_files_with_fake_matplotlib(monkeypatch, tmp_path):
    written = []

    class FakeAxis:
        def fill_between(self, *args, **kwargs):
            pass

        def plot(self, *args, **kwargs):
            pass

        def legend(self):
            pass

        def set_title(self, title):
            self.title = title

    class FakeFigure:
        def savefig(self, path):
            written.append(path)
            path.write_text("svg", encoding="utf-8")

    pyplot = types.ModuleType("matplotlib.pyplot")
    pyplot.subplots = lambda **kwargs: (FakeFigure(), FakeAxis())
    pyplot.show = lambda: written.append("show")
    pyplot.close = lambda figure: None
    matplotlib = types.ModuleType("matplotlib")
    matplotlib.__path__ = []
    matplotlib.pyplot = pyplot
    monkeypatch.setitem(sys.modules, "matplotlib", matplotlib)
    monkeypatch.setitem(sys.modules, "matplotlib.pyplot", pyplot)

    returns = _series(18, 0.001, 0.01)
    benchmark = _series(19, 0.0005, 0.008)
    _plot_backtest(returns, benchmark, tmp_path)
    assert {path.name for path in written} == {"equity.svg", "drawdown.svg"}
    assert all(path.exists() for path in written)

    written.clear()
    _plot_backtest(returns, benchmark, None)
    assert "show" in written


def test_tpsl_backtest_without_duration_yields_none():
    returns = _series(20, 0.001, 0.01)
    trades = pd.DataFrame({"returns": returns})
    metrics = backtest_tpsl_portfolio(trades, benchmark=_series(21, 0.0, 0.008))
    assert metrics.average_trade_duration is None
    zeros = pd.DataFrame(
        {
            "returns": returns,
            "duration": pd.Series(
                pd.to_timedelta(["0h"] * len(returns)), index=returns.index
            ),
        }
    )
    metrics = backtest_tpsl_portfolio(zeros, benchmark=_series(21, 0.0, 0.008))
    assert metrics.average_trade_duration is None


def test_as_returns_series_uses_first_dataframe_column():
    frame = pd.DataFrame({"A": [0.1, 0.2], "B": [0.3, 0.4]})
    series = _as_returns_series(frame)
    assert series.tolist() == [0.1, 0.2]


def test_sortino_uses_downside_deviation_over_all_periods():
    returns = pd.Series([0.02, -0.01, 0.02, -0.01])
    metrics = compute_metrics(returns, timeframe=1)
    annual_return = float(returns.mean())
    downside_deviation = float(
        np.sqrt(np.mean(np.minimum(returns.to_numpy(), 0.0) ** 2))
    )
    assert metrics.sortino == pytest.approx(annual_return / downside_deviation)


def test_tpsl_backtest_ignores_nat_durations():
    index = pd.date_range("2024-01-01", periods=3, freq="D")
    trades = pd.DataFrame(
        {
            "returns": pd.Series([0.01, -0.02, 0.03], index=index),
            "duration": pd.Series(pd.to_timedelta(["1h", None, "2h"]), index=index),
        }
    )
    metrics = backtest_tpsl_portfolio(
        trades,
        benchmark=pd.Series([0.0, 0.0, 0.0], index=index),
    )
    assert metrics.average_trade_duration == "1H 30min"


def test_risk_contribution_is_covariance_based():
    returns = pd.DataFrame({"A": [0.01, -0.02, 0.03, 0.0]})
    metrics = backtest_static_portfolio(
        [1.0],
        returns,
        benchmark=pd.Series([0.0, 0.0, 0.0, 0.0], index=returns.index),
        risk_contribution=True,
    )
    assert metrics.risk_contribution == {"A": pytest.approx(1.0)}
