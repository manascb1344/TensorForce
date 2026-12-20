# PROJECT KNOWLEDGE BASE

**Generated:** 2026-12-17T18:26:41Z
**Commit:** b405966
**Branch:** main

## OVERVIEW
TensorForce — ML-based automated stock-trading platform: React/Vite dashboard (`WebD`), Express+Mongoose marketplace/auth API (`backend`), modular Python ML package (`ML/tensorforce_ml`) + Flask prediction/sentiment services (`ML`).

## STRUCTURE
```
TensorForce/
├── WebD/           # Vite 5 + React 18 SPA: landing page, dashboard, CompanyFinancials sub-app
├── backend/        # Express API on :5000 (single file); 2 MongoDB Atlas DBs via Mongoose
├── ML/             # `tensorforce_ml` package (features, models, backtest, services, trading) + CLI + tests
├── content/        # stray 0-byte INFY.h5 copy; nothing references it
└── .github/        # CI/CD workflows (webd, backend, ml, docker), Dependabot
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Frontend entry | `WebD/src/main.jsx` → `AppRoutes.jsx` | Auth0Provider, ContextProvider, BrowserRouter |
| Landing page `/` | `WebD/src/App.jsx`, `WebD/src/components/` | sections composed in App.jsx |
| Dashboard `/dashboardv2/*` | `WebD/src/MainDashboard/Dashv2.jsx` | nested routes; see MainDashboard AGENTS.md |
| Company financials `/financials` | `WebD/src/MainDashboard/CompanyFinancials/` | Finnhub + TradingView + Alpaca orders |
| Backend API | `backend/index.js` | 11 routes, port 5000; models in `userDetails.js`, `modelDetails.js` |
| ML entry / CLI | `ML/tensorforce_ml/__main__.py` | `python -m tensorforce_ml <command>` from `ML/`; see `ML/README.md` |
| ML training | `ML/tensorforce_ml/models.py` | Nifty-500 symbol `.h5` + `.scaler.joblib` in `ML/models/`; checkpoint resumes |
| ML sentiment service | `ML/tensorforce_ml/services/sentiment.py` (standalone Flask `:5050`); backend sentiment | Dashboard sentiment comes only from the backend `/api/market/sentiment` proxy (live Finnhub company news scored in `backend/market.js`); `POST /api/dashboard` includes sentiment too. There is no `SENTIMENT_API_URL`. |
| ML prediction API | `ML/tensorforce_ml/services/prediction.py` | `/predict`, `/get_signals/<symbol>`, optional `/predict_and_trade` |
| Backtest metrics | `ML/tensorforce_ml/backtest.py` | canonical `compute_metrics` + static/dynamic/tpsl wrappers |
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
| `PriceDirectionModel` | class | `ML/tensorforce_ml/models.py` | - | Keras Dense classifier paired with fitted scaler |
| `compute_metrics` | function | `ML/tensorforce_ml/backtest.py` | - | pure portfolio risk/return metric engine |

## CONVENTIONS
- Frontend: function components + hooks; Vite 5 (`WebD/package.json`, `"type": "module"`); Tailwind first, MUI only in `Profile.jsx` + `QuickTrade.jsx`, styled-components only in `QuickTrade.jsx`.
- Two UI trees with duplicated shell components: `WebD/src/components` (landing, `App.jsx`) vs `WebD/src/MainDashboard` (dashboard, `Dashv2.jsx`); both have Navbar/Footer/Header/Button.
- Backend: ESM, Express + Mongoose; env via `process.env` only (no dotenv dependency); two separate Mongo Atlas connections.
- ML: modular package `ML/tensorforce_ml/`; run CLI from `ML/` (`python -m tensorforce_ml --help`). Paths resolve from `tensorforce_ml/config.py`, not CWD; heavy optional imports are lazy.
- Shared ML recipe: `features.py` builds pct_change returns → `returns t-1`, rolling mean/std 15/60 shifted → 80/20 split → `StandardScaler` → `Dense(75)` sigmoid → `<SYMBOL>.h5` + `<SYMBOL>.scaler.joblib`; signals threshold probability at 0.5.
- Style guides per `contributing.md`: Airbnb JS + PEP 8; actual indentation mixes tabs (dashboard) and 2 spaces (landing).

## ANTI-PATTERNS (THIS PROJECT)
- Never commit secrets or credentials: use `.env` env vars only; Alpaca credentials are read via `AlpacaCredentials.from_env()`. Server-side Finnhub/FMP/Alpaca keys belong in backend env only; EmailJS public IDs are the one documented browser exception (see `docs/AUTH.md`).
- Never commit ML artifacts: `*.h5`, `*.joblib`, `ML/models/`, checkpoints and generated CSVs are ignored regenerable outputs.
- Keep ML code in `tensorforce_ml/`: do not re-add standalone training/serving scripts, duplicate feature or backtest implementations, or CWD-relative paths. `ML/notebooks/` is archival research only.
- Model inference must always use the scaler saved with the model (`PriceDirectionModel.load`); never refit on a single feature row.
- Don't add hardcoded URLs or API keys to client code. The WebD API layer is `WebD/src/lib/api.js`, a barrel over `WebD/src/lib/api/*` modules (`client.js` `backendRequest` with Bearer auth, `backend.js`, `market.js`, `alpaca.js`, `errors.js`, `contact.js`, `requestOptions.js`); base URL comes from `VITE_API_BASE_URL` with no source fallback. Market and Alpaca calls go through the backend `/api/market/*` and `/api/alpaca/*` proxies. Dashboard data comes from `POST /api/dashboard`. EmailJS public IDs are the one documented browser exception (see `docs/AUTH.md`).
- Key status is write-only over HTTP: `GET /api/keys/:email` returns `{success:true, hasApiKey, hasApiSecretKey}` flags and `GET /api/models/buyers/:model_id` returns a safe `[{owned:true}]`/`[]` ownership array, with no plaintext key material in auth or legacy mode. All non-2xx JSON errors use the canonical `{error}` envelope from `backend/error-response.js`. `/api/authenticate` auto-creates unknown users; CORS origins come from `CORS_ORIGINS` (required in production). See `docs/AUTH.md`.
- Don't treat root `package.json` or `craco.config.js` as active: the app build is Vite in `WebD/`. Root/WebD/backend each carry multiple lockfiles — use yarn per docs, don't add another.

## UNIQUE STYLES
- Landing: Tailwind class tokens in `WebD/src/style.js` (`styles`, `layout`), content arrays in `WebD/src/constants/index.js`, asset barrel `WebD/src/assets/index.js`, Lottie JSONs imported by section components.
- Dashboard: Tailwind `dark:` classes driven by `currentMode === "Dark"` wrapper in `Dashv2.jsx`; custom palette/screens in `WebD/tailwind.config.cjs`; `material.css` (3.4 MB minified) imported globally by `Dashv2.jsx`.
- ML notebooks: archived in `ML/notebooks/`; inspect code cells only (`jq '.cells[].source'`) — outputs can be large and leak local paths.

## COMMANDS
```bash
cd WebD && yarn install && yarn dev        # Vite dev server :5173 (README says :3000)
cd WebD && yarn build                      # vite build → WebD/dist
cd backend && yarn install && yarn dev     # nodemon index.js :5000 (needs Mongo env)
cd ML && python -m tensorforce_ml train           # bulk-train Nifty-500 models into ML/models/
cd ML && python -m tensorforce_ml serve-sentiment # Flask sentiment API :5050
cd ML && python -m tensorforce_ml serve-predict   # prediction/signal API :5001
cd ML && python -m pytest tests -q                # ML unit tests (CI: python -m pytest ML/tests -q)
```
ML checks: `python -m compileall -q ML` and `python -m pytest ML/tests -q` (also run in CI).

## NOTES
- ML setup/usage: see `ML/README.md`; dependencies are in `ML/requirements.txt`, `ML/requirements-dev.txt`, and slim image deps in `ML/requirements-runtime.txt`.
- Frontend code reads `VITE_AUTH0_DOMAIN/CLIENT_ID` and `VITE_AUTH0_AUDIENCE/SCOPE`; the single `Auth0Provider` lives in `WebD/src/main.jsx` and `Dashv2.jsx` only consumes `useAuth0` where needed. The backend accepts standard `email`/`email_verified` claims or namespaced claims when `AUTH0_CLAIM_NAMESPACE` is set (namespaced first, standard fallback). Market proxy `GET` responses cache for `MARKET_CACHE_TTL_MS` (default 30000, `X-Cache` HIT/MISS); sentiment is computed live in the backend from Finnhub company news via `pooledFetch` (`backend/http.js`), has its own 60 second cache, and has no `SENTIMENT_API_URL`.
- Nested dashboard routes use absolute paths (`path="/orders"`) under the `/dashboardv2/*` wildcard while Sidebar links go to `/dashboardv2/<name>` — verify routing before trusting it.
- `WebD/backup/` is an empty untracked skeleton; `content/models/INFY.h5` is 0 bytes.
- `node_modules` is not installed anywhere, so no frontend build/tests can run without an install; no `.env` is gitignored.
