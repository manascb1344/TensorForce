# ML KNOWLEDGE BASE

**Why this file:** score 9 — 52 source files, 7 subdirs; separate Python/ML domain from WebD/backend.

## OVERVIEW
Python ML research + trading code (TensorFlow/Keras, PyTorch, scikit-learn, yfinance, Alpaca, Lumibot) and Flask APIs; notebooks and scripts only — no package manifest at root, no CLI args, no tests.

## STRUCTURE
```
ML/
├── model1/            # MRF price forecasting (Keras Dense/Conv1D/LSTM notebooks) + tuner trials + SavedModels
├── model2/            # INFY.NS DNN classifier notebooks, Backtest lib, reversal + FastAPI prototypes
├── ManasTest/         # bulk Nifty-500 trainer → 500 .h5 in models/, Deploy.py /predict, backtest copy
├── Deployment/        # stale Flask /predict endpoints + notuuseapp.py (INFY trainer)
├── Alpaca/            # live paper-trading loops (RandomForest on 5m closes; SPY / S&P list)
├── News/              # Flask sentiment API :5050 (distilBERT) + FinBERT Lumibot trader + requirements.txt
└── ManasLatest19.01/  # empty app.py stub
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Train per-symbol models | `ManasTest/h5create.py` | reads `ind_nifty500list.csv`, resumes via `checkpoint.txt`, saves `models/<SYM>.NS.h5` |
| Serve one prediction | `ManasTest/Deploy.py` | Flask `POST /predict` :5000; hardcoded `"INFY.NS "`, loads `{symbol}.h5` relative to CWD |
| Portfolio metrics | `model2/Backtest.py`, `ManasTest/Backtest.py` | `backtest_static/dynamic/tpsl_portfolio`; duplicated; benches `^NSEI` / `^GSPC`; writes SVGs to CWD |
| Sentiment API | `News/app.py` | Standalone Flask `POST /get_sentiment` :5050. The dashboard never calls it directly: backend `/api/market/sentiment` scores live Finnhub company news in process, and `POST /api/dashboard` includes sentiment. There is no `SENTIMENT_API_URL`. |
| Live trading | `Alpaca/UpdatedAlpacam1.py`, `Alpaca/ManasWorkingm1.py` | RandomForest; market-hours gate; runs at import |
| Legacy trader | `Trader.py` | active half is PyTorch LSTM + Lumibot; lines 1-141 commented out |
| Interactive demo | `test.py` | MySQL `stocks` DB + Keras LSTM forecasts for META/GOOGL/AMZN |
| Notebooks (model1) | `model1/{Model1,NEW_MODEL,Untitled14}.ipynb` | MRF; Untitled14 trains model_1..model_5 (Conv1D, 2×LSTM) |
| Notebooks (model2) | `model2/{DNN,model2,reversal}.ipynb` | INFY.NS classifier; `reversal` is rule-based SBIN breakout |
| Notebooks (ManasTest) | `ManasTest/{model,createh5}.ipynb` | AAPL research + notebook copy of bulk trainer |
| Data helper | `model2/utils.py` | `preprocessdata_yf(symbol)` OHLCV |
| Dependencies | `News/requirements.txt` | only requirements file; omits tensorflow/keras |

## CONVENTIONS
- Run scripts from their own directory: all paths (`models/`, `MRF.csv`, `<symbol>.h5`) are CWD-relative; no argparse.
- Feature recipe (copy-pasted everywhere): pct_change returns; `returns t-1`, rolling mean/std 15/60 shifted 1; 80/20 split; `StandardScaler`; `Dense(75, relu)` → `Dense(1, sigmoid)`, binary_crossentropy/adam, 15 epochs batch 150; save `<SYMBOL>.h5`; signal `np.where(prediction == 0, -1, 1)`.
- Flask apps bind default :5000 (`app.run(debug=True)`) except `News/app.py` :5050; ports collide if run together.
- Notebooks read/write CWD files; inspect code cells only (`jq '.cells[].source'`) — outputs are huge and leak Windows/Colab paths.

## ANTI-PATTERNS
- Hardcoded credentials in tracked files: Mongo Atlas URI in `News/SentimentBot.py`, MySQL root password in `test.py`, placeholder Alpaca keys in Trader/notebooks; env names disagree across scripts (`TRADER_API_KEY_SECRET`, `TRADER_API_SECRET`, `TRADING_CLIENT_KEY*`, `ALPACA_CLIENT_KEY*`).
- Broken as written: `Trader.py` (no `import os`, `REST` only in commented import, DataLoader tuples mismatch, missing `lstm_model.pth`); `Deployment/alpaca.py` and `Alpaca/*.py` (no `import os`); `Deployment/Givereq.py` (unfitted scaler); `model2/DNNgenerateh5.py` (undefined `StandardScaler`/`model`, wrong route signature); `News/app.py` (no `import os`); `News/SentimentBot.py` (imports nonexistent `estimate_sentiment`); `ManasTest/Deploy.py` (`"INFY.NS "` trailing space, model path mismatch with `models/`).
- Inference bug repeated: `StandardScaler().fit_transform` on a single row always yields zeros; training scalers are never saved.
- Duplication: `Backtest.py` ×2; Dense pipeline in ~9 files; `createh5.ipynb` vs `h5create.py`; `Untitled14.ipynb` vs `Model1.ipynb`; `Deployment/notuuseapp.py` saves to Colab `/content/models/`; `model2/API_connection_for_new_model.ipynb` has `C:\Users\KAIRAV\...` paths and mocked indicators.
- Never commit weights/CSVs/bytecode: `.gitignore` covers none of `.h5`, `.csv`, `__pycache__`; `ManasTest/models/` alone has 500 `.h5`, plus SavedModels and 10 tuner trials.
- `ML/model1/model3.py` is not a stock model — it is a broken snscrape/VADER tweet-sentiment script.
