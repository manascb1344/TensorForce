# TensorForce ML

Python package for price-direction models, portfolio backtests, inference and
sentiment services, and the experimental live-trading strategies.

## Layout

```
ML/
├── tensorforce_ml/          # production package
│   ├── config.py            # paths, env lookup, Alpaca credentials
│   ├── data.py              # yfinance download + column normalisation
│   ├── features.py          # shared return/volatility features and signals
│   ├── models.py            # Keras classifier + scaler persistence
│   ├── backtest.py          # pure metric engine and optional charts
│   ├── services/
│   │   ├── prediction.py    # Flask prediction/signal API app factory
│   │   └── sentiment.py     # SentimentService + Flask sentiment API
│   ├── trading/
│   │   ├── alpaca.py        # broker client helpers and market-hours gate
│   │   ├── rf_trader.py     # intraday random-forest trader
│   │   ├── finbert.py       # lazy FinBERT headline sentiment model
│   │   ├── lstm.py          # PyTorch LSTM model helpers
│   │   └── strategies.py    # Lumibot sentiment/LSTM strategy runners
│   └── __main__.py          # CLI entry point
├── data/                    # input lists and research CSV (tracked)
├── notebooks/               # archived research notebooks (not maintained)
├── tests/                   # pytest suite (numpy/pandas only)
├── models/                  # generated model/scaler/checkpoint output (ignored)
├── requirements.txt         # training + serving stack
├── requirements-dev.txt     # tests (used by CI)
└── requirements-runtime.txt # slim sentiment image dependencies
```

## Setup

```bash
cd ML
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
```

For runtime-only serving, `pip install -r requirements-runtime.txt` (plus
the selected ML/trading extras) is enough.

The package is importable from the `ML` directory or after
`pip install -e .`; tests add `ML/` to `sys.path` via `tests/conftest.py`.

## Commands

Run all commands from `ML/`:

```bash
python -m tensorforce_ml train                      # train Nifty-500 models
python -m tensorforce_ml serve-predict              # prediction/signal API (:5001)
python -m tensorforce_ml serve-predict --enable-trading
python -m tensorforce_ml serve-sentiment            # sentiment API (:5050)
python -m tensorforce_ml trade-rf --once            # one RF trading cycle
python -m tensorforce_ml trade-sentiment            # MongoDB buyer strategies
python -m tensorforce_ml backtest-lstm              # LSTM backtest
```

Training reads `data/nifty500.csv`, appends `.NS`, resumes from
`models/checkpoint.txt`, and writes `<symbol>.h5` plus `<symbol>.scaler.joblib`.

Checks (from the repository root):

```bash
python -m compileall -q ML
python -m pytest ML/tests -q
```

## Environment

- `MODEL_DIR` / `--models-dir` override the model directory.
- `PREDICT_HOST` (default `127.0.0.1`), `PREDICT_PORT` (default `5001`).
- `SENTIMENT_HOST` (`127.0.0.1`), `SENTIMENT_PORT` (`5050`),
  `SENTIMENT_CORS_ORIGIN`, `SENTIMENT_SYMBOL`, `SENTIMENT_MAX_ARTICLES`,
  `SENTIMENT_CACHE_TTL_SECONDS`.
- `ALPACA_API_KEY`, `ALPACA_API_SECRET` (legacy `ALPACA_CLIENT_KEY` /
  `ALPACA_CLIENT_SECRET_KEY` also accepted), `ALPACA_BASE_URL`.
- `MONGODB_URI` plus optional `MODELS_DB_NAME`, `MODELS_COLLECTION`,
  `MODEL_ID` for `trade-sentiment`.

## Conventions

- Pure feature, metric and model logic lives in `tensorforce_ml/`; Flask apps
  are created through app factories so services can be tested with fakes.
- Heavy/optional imports (TensorFlow, scikit-learn, torch, transformers,
  lumibot, Alpaca, Flask) stay inside the functions or modules that need them,
  keeping the core package importable with just numpy and pandas.
- All paths are resolved from `tensorforce_ml/config.py`, never from the
  current working directory.
- Every trained model is saved with its fitted scaler; inference never refits a
  scaler on a single row.
- Follow PEP 8 and keep public functions typed.
