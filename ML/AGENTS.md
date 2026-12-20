# ML KNOWLEDGE BASE

**Why this file:** ML is a standalone Python subsystem inside the TensorForce repo.

## OVERVIEW
`ML/` is a modular Python package (`tensorforce_ml`) for TensorFlow price-direction
models, portfolio backtests, Flask prediction/sentiment services and experimental
live trading. Research notebooks are archived and not part of the runtime path.

## STRUCTURE
```
ML/
├── tensorforce_ml/
│   ├── config.py        # paths, env helpers, AlpacaCredentials
│   ├── data.py          # yfinance download + OHLCV normalisation
│   ├── features.py      # shared 5-feature pipeline, labels, signals
│   ├── models.py        # PriceDirectionModel + scaler persistence + training
│   ├── backtest.py      # PortfolioMetrics + static/dynamic/tpsl backtests
│   ├── services/        # prediction.py and sentiment.py Flask app factories
│   ├── trading/         # alpaca helpers, RF trader, FinBERT, LSTM, Lumibot strategies
│   └── __main__.py      # CLI (`python -m tensorforce_ml ...`)
├── data/                # nifty500.csv, sp500_symbols.txt, MRF.csv
├── notebooks/           # archived experiments (not maintained)
├── tests/               # pytest (numpy/pandas only)
├── requirements.txt     # training/serving stack
├── requirements-dev.txt # CI test deps
└── requirements-runtime.txt # slim sentiment image deps
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| CLI entry | `ML/tensorforce_ml/__main__.py` | train, serve-predict, serve-sentiment, trade-rf, trade-sentiment, backtest-lstm |
| Feature/label recipe | `ML/tensorforce_ml/features.py` | single source of truth |
| Train/save/load models | `ML/tensorforce_ml/models.py` | saves `.h5` + `.scaler.joblib`; checkpoint helpers |
| Portfolio metrics | `ML/tensorforce_ml/backtest.py` | pure `compute_metrics`, optional benchmark download |
| Prediction API | `ML/tensorforce_ml/services/prediction.py` | `/predict`, `/get_signals/<symbol>`, optional `/predict_and_trade` |
| Sentiment API | `ML/tensorforce_ml/services/sentiment.py` | `SentimentService`, `/health`, `/get_sentiment` |
| Live trading | `ML/tensorforce_ml/trading/` | Alpaca helpers, RF trader, FinBERT/LSTM Lumibot strategies |
| Input data | `ML/data/` | `nifty500.csv`, `sp500_symbols.txt` |

## CONVENTIONS
- Run commands from `ML/`: `python -m tensorforce_ml <command>`.
- Package import root is `ML/`; `tests/conftest.py` inserts it into `sys.path`.
- Heavy optional deps are imported lazily; core modules need only numpy/pandas.
- Model outputs go to `ML/models/` (ignored); checkpoint is `models/checkpoint.txt`.
- PEP 8; typed public functions; services use app factories and injectable dependencies.

## ANTI-PATTERNS
- Never click or refit a scaler on a single feature row; use the scaler saved with the model.
- Never add credentials or CWD-relative file paths.
- Never duplicate feature engineering or backtest implementations across scripts.
- Do not commit `*.h5`, scalers, `ML/models/`, or generated CSV/notebook output; see `.gitignore`.
- `ML/notebooks/` is archival research only; production changes belong in `tensorforce_ml/` and `tests/`.
