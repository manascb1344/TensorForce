# PROJECT KNOWLEDGE BASE

**Generated:** 2026-12-17T18:26:41Z
**Commit:** b405966
**Branch:** main

## OVERVIEW
TensorForce — ML-based automated stock-trading platform: React/Vite dashboard (`WebD`), Express+Mongoose marketplace/auth API (`backend`), Python/TensorFlow ML scripts + Flask sentiment service (`ML`).

## STRUCTURE
```
TensorForce/
├── WebD/           # Vite 5 + React 18 SPA: landing page, dashboard, CompanyFinancials sub-app
├── backend/        # Express API on :5000 (single file); 2 MongoDB Atlas DBs via Mongoose
├── ML/             # Python training/backtest scripts + notebooks + Flask services; no Python manifest at root
├── content/        # stray 0-byte INFY.h5 copy; nothing references it
└── .github/        # Dependabot (npm in /WebD) only; no CI, no tests
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Frontend entry | `WebD/src/main.jsx` → `AppRoutes.jsx` | Auth0Provider, ContextProvider, BrowserRouter |
| Landing page `/` | `WebD/src/App.jsx`, `WebD/src/components/` | sections composed in App.jsx |
| Dashboard `/dashboardv2/*` | `WebD/src/MainDashboard/Dashv2.jsx` | nested routes; see MainDashboard AGENTS.md |
| Company financials `/financials` | `WebD/src/MainDashboard/CompanyFinancials/` | Finnhub + TradingView + Alpaca orders |
| Backend API | `backend/index.js` | 11 routes, port 5000; models in `userDetails.js`, `modelDetails.js` |
| ML bulk training | `ML/ManasTest/h5create.py` | 500 per-symbol `.h5` in `ML/ManasTest/models/` |
| ML sentiment service | `ML/News/app.py` (standalone Flask `:5050`); backend sentiment | Dashboard sentiment comes only from the backend `/api/market/sentiment` proxy (live Finnhub company news scored in `backend/market.js`); `POST /api/dashboard` includes sentiment too. There is no `SENTIMENT_API_URL`. |
| Backtest metrics | `ML/model2/Backtest.py`, `ML/ManasTest/Backtest.py` | duplicated; benchmarks `^NSEI` / `^GSPC` |
| Env var names | `.env`, `.env.example` | tracked; names mismatch across components |
| Known backlog | `improvements.md` | 14 open issues/ideas |

## CODE MAP
JSX symbol centrality is unmeasured (no `node_modules`/TypeScript → tsserver unavailable); refs below are file counts from ast-grep/grep. Python symbols via LSP.
| Symbol | Type | Location | Refs | Role |
|--------|------|----------|------|------|
| `AppRoutes` | component | `WebD/src/AppRoutes.jsx` | 1 | top-level routes; `ProtectedRoute` guards `/dashboardv2/*` |
| `Dashv2` | component | `WebD/src/MainDashboard/Dashv2.jsx` | 1 | dashboard shell + nested routes |
| `useStateContext` | hook | `WebD/src/MainDashboard/contexts/ContextProvider.jsx` | 17 | global theme/menu state |
| `StockContext` | context | `WebD/src/MainDashboard/CompanyFinancials/context/StockContext.js` | 7 | selected symbol for financials |
| `Navbar` | component | `WebD/src/components/Navbar.jsx` | 10 | landing navbar (duplicate names exist) |
| `UserDetails` | Mongoose model | `backend/userDetails.js` | 1 | users/transactions/portfolios DB |
| `ModelDetails` | Mongoose model | `backend/modelDetails.js` | 1 | model marketplace DB |
| `LSTMModel` | class | `ML/Trader.py` | 0 | PyTorch LSTM (broken script) |
| `backtest_dynamic_portfolio` | function | `ML/model2/Backtest.py` | 4 | portfolio metrics; duplicated in ManasTest |

## CONVENTIONS
- Frontend: function components + hooks; Vite 5 (`WebD/package.json`, `"type": "module"`); Tailwind first, MUI only in `Profile.jsx` + `QuickTrade.jsx`, styled-components only in `QuickTrade.jsx`.
- Two UI trees with duplicated shell components: `WebD/src/components` (landing, `App.jsx`) vs `WebD/src/MainDashboard` (dashboard, `Dashv2.jsx`); both have Navbar/Footer/Header/Button.
- Backend: ESM, Express + Mongoose; env via `process.env` only (no dotenv dependency); two separate Mongo Atlas connections.
- ML: CWD-relative paths and hardcoded tickers in each script/notebook — run from each script's directory (`cd ML/ManasTest && python h5create.py`).
- Shared ML recipe: pct_change returns → `returns t-1`, rolling mean/std 15/60 shifted → 80/20 split → `StandardScaler` → `Dense(75)` sigmoid → `<SYMBOL>.h5`; signal `np.where(prediction == 0, -1, 1)`.
- Style guides per `contributing.md`: Airbnb JS + PEP 8; actual indentation mixes tabs (dashboard) and 2 spaces (landing).

## ANTI-PATTERNS (THIS PROJECT)
- Never commit secrets: `.env` is tracked with live-looking keys; Mongo credentials are hardcoded in `backend/userDetails.js` + `modelDetails.js`; MySQL password in `ML/test.py`. Server-side Finnhub/FMP/Alpaca keys belong in backend env only; EmailJS public IDs are the one documented browser exception (see `docs/AUTH.md`). `.gitignore` ignores only `.ipynb_checkpoints`, `node_modules`, `logs`.
- Never add model weights/CSV/`__pycache__` artifacts: 516 `.h5` + CSVs + SavedModel dirs are already tracked, as is `__pycache__`.
- Don't rely on broken ML scripts as-is: `Trader.py`, `Deployment/alpaca.py`, `Alpaca/*.py`, `News/app.py` use `os`/`REST` without imports; `Deployment/Givereq.py` uses an unfitted scaler; `model2/DNNgenerateh5.py` uses undefined `StandardScaler`/`model`; `ManasTest/Deploy.py` hardcodes `"INFY.NS "` (trailing space) and loads from CWD; `News/SentimentBot.py` imports nonexistent `estimate_sentiment`.
- Don't duplicate code further: `Backtest.py` exists twice; the Dense pipeline is copy-pasted across `model2`, `ManasTest`, `Deployment`; `createh5.ipynb` ≈ `h5create.py`; `Untitled14.ipynb` supersedes `Model1.ipynb`.
- Don't add hardcoded URLs or API keys to client code. The WebD API layer is `WebD/src/lib/api.js`, a barrel over `WebD/src/lib/api/*` modules (`client.js` `backendRequest` with Bearer auth, `backend.js`, `market.js`, `alpaca.js`, `errors.js`, `contact.js`, `requestOptions.js`); base URL comes from `VITE_API_BASE_URL` with no source fallback. Market and Alpaca calls go through the backend `/api/market/*` and `/api/alpaca/*` proxies. Dashboard data comes from `POST /api/dashboard`. EmailJS public IDs are the one documented browser exception (see `docs/AUTH.md`).
- Key status is write-only over HTTP: `GET /api/keys/:email` returns `{success:true, hasApiKey, hasApiSecretKey}` flags and `GET /api/models/buyers/:model_id` returns a safe `[{owned:true}]`/`[]` ownership array, with no plaintext key material in auth or legacy mode. All non-2xx JSON errors use the canonical `{error}` envelope from `backend/error-response.js`. `/api/authenticate` auto-creates unknown users; CORS origins come from `CORS_ORIGINS` (required in production). See `docs/AUTH.md`.
- Don't treat root `package.json` or `craco.config.js` as active: the app build is Vite in `WebD/`. Root/WebD/backend each carry multiple lockfiles — use yarn per docs, don't add another.

## UNIQUE STYLES
- Landing: Tailwind class tokens in `WebD/src/style.js` (`styles`, `layout`), content arrays in `WebD/src/constants/index.js`, asset barrel `WebD/src/assets/index.js`, Lottie JSONs imported by section components.
- Dashboard: Tailwind `dark:` classes driven by `currentMode === "Dark"` wrapper in `Dashv2.jsx`; custom palette/screens in `WebD/tailwind.config.cjs`; `material.css` (3.4 MB minified) imported globally by `Dashv2.jsx`.
- ML notebooks: code cells only; embedded outputs bloat files (6.2 MB raw vs 76 KB code) and leak local Windows/Colab paths — strip outputs before reading (`jq '.cells[].source'`).

## COMMANDS
```bash
cd WebD && yarn install && yarn dev        # Vite dev server :5173 (README says :3000)
cd WebD && yarn build                      # vite build → WebD/dist
cd backend && yarn install && yarn dev     # nodemon index.js :5000 (needs Mongo env)
cd ML/News && python app.py                # Flask sentiment API :5050
cd ML/ManasTest && python h5create.py      # bulk-train Nifty-500 .h5 (resumes via checkpoint.txt)
cd ML/ManasTest && python Deploy.py        # Flask /predict :5000 (CWD-sensitive)
```
No test/lint/typecheck scripts exist; `backend` `npm test` is a placeholder that exits 1.

## NOTES
- README/contributing say `pip install -r requirements.txt` in `ML/`, but no such file exists; only `ML/News/requirements.txt` (no tensorflow/keras).
- Frontend code reads `VITE_AUTH0_DOMAIN/CLIENT_ID` and `VITE_AUTH0_AUDIENCE/SCOPE`; the single `Auth0Provider` lives in `WebD/src/main.jsx` and `Dashv2.jsx` only consumes `useAuth0` where needed. The backend accepts standard `email`/`email_verified` claims or namespaced claims when `AUTH0_CLAIM_NAMESPACE` is set (namespaced first, standard fallback). Market proxy `GET` responses cache for `MARKET_CACHE_TTL_MS` (default 30000, `X-Cache` HIT/MISS); sentiment is computed live in the backend from Finnhub company news via `pooledFetch` (`backend/http.js`), has its own 60 second cache, and has no `SENTIMENT_API_URL`.
- Nested dashboard routes use absolute paths (`path="/orders"`) under the `/dashboardv2/*` wildcard while Sidebar links go to `/dashboardv2/<name>` — verify routing before trusting it.
- `WebD/backup/` is an empty untracked skeleton; `content/models/INFY.h5` is 0 bytes; `ML/ManasLatest19.01/app.py` and `ML/model2/rough.ipynb` are empty.
- `node_modules` is not installed anywhere, so no frontend build/tests can run without an install; no `.env` is gitignored.
