# WEBD/SRC/MAINDASHBOARD/COMPANYFINANCIALS KNOWLEDGE BASE

**Why this file:** score 9 — 22 files, 5 subdirs; self-contained financials sub-app with its own context, API client and data providers.

## OVERVIEW
Stock research sub-app rendered at `/financials`: symbol search, quote/overview cards, TradingView chart and Alpaca market orders; search/profile/quote data is proxied through the backend `/api/market/finnhub/*` routes.

## STRUCTURE
```
CompanyFinancials/
├── CompanyFinancials.jsx  # entry; StockContext({stockSymbol default "MSFT"}), renders components/Dashboard
├── components/            # Dashboard, Header, Search, SearchResults, Overview, Details, Card, Chart, ChartFilter, ThemeIcon, a.css
├── constants/             # config.js (chartConfig timeframes), mock.js (commented)
├── context/               # StockContext.js (React context for selected symbol)
├── utils/                 # api/stock-api.js (backend market proxy fetchers), helpers/date-helper.js
├── Services/AlpacaAPI.js  # dead apisauce wrapper
├── Home.jsx, Account.jsx, Stock.jsx  # dead react-bootstrap experiment
└── AlpacaDash.jsx         # dead; imports missing ./AlpacaContext/StockContext
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Entry/route | `CompanyFinancials.jsx` | rendered by `../Dashv2.jsx` at `/financials` |
| Symbol selection | `components/Search.jsx` → `SearchResults.jsx` | `searchSymbol` (backend Finnhub proxy) → `setStockSymbol` on StockContext |
| Quote/details | `components/Dashboard.jsx` | `fetchStockDetails` + `fetchQuote` on symbol change; renders Overview/Details/Header/Chart |
| Chart | `components/Chart.jsx` | active `react-tradingview-widget`; ~55 lines of commented embed above it |
| Orders | `components/Header.jsx` | POST backend `/api/alpaca/orders` through `lib/api.js` with a numeric quantity; quantity input |
| Finnhub API | `utils/api/stock-api.js` | wraps `lib/api.js` `finnhubSearch`/`finnhubProfile`/`finnhubQuote` against the backend `/api/market/finnhub/*` proxy; `searchSymbol`, `fetchStockDetails`, `fetchQuote` |
| Timeframes | `constants/config.js` | `chartConfig` (1D/1W/1M/1Y resolutions) — currently unreferenced |
| Date helpers | `utils/helpers/date-helper.js` | convert/create date helpers — currently unreferenced |
| Styling | `components/a.css` | imported by `components/Dashboard.jsx`; otherwise Tailwind (uses undefined `font-quicksand`) |

## CONVENTIONS
- Selected symbol lives in `StockContext`; components read via `useContext(StockContext)` and fetch in `useEffect([stockSymbol])`, clearing state to `{}` on error.
- Uses dashboard `useStateContext()` from `../../contexts/ContextProvider` for theme; Tailwind dark classes; `react-toastify` for order errors; `react-icons`; `react-tradingview-widget`.
- Live UI path is only `CompanyFinancials.jsx → components/Dashboard.jsx → {Chart, Header → Search → SearchResults, Overview, Details} → Card`; everything else is dead.
- JSDoc comments exist in `stock-api.js`; components are function components with default exports.

## ANTI-PATTERNS
- Never add provider keys or direct provider hosts to client code: Finnhub/FMP/sentiment calls go through the backend `/api/market/*` proxy and Alpaca orders/data through `/api/alpaca/*`.
- Dead/broken code: `Home.jsx` (class component importing undeclared `react-bootstrap` + `Services/AlpacaAPI.js` → undeclared `apisauce`), `Account.jsx`, `Stock.jsx`, `AlpacaDash.jsx` (imports nonexistent `./AlpacaContext/StockContext`), `components/ChartFilter.jsx`, `components/ThemeIcon.jsx` (commented out), `constants/mock.js` (commented), `constants/config.js`, `utils/helpers/date-helper.js`.
- `Header.jsx` mixes search header + order placement and is called with `name` in one branch and `stockDetails` in another; `quantity` can be 0/NaN.
- `currentMode` is used as a boolean in Card/Details/Search/Chart (`Themes.DARK` always); `font-quicksand` is not defined in `tailwind.config.cjs`.
- `Chart.jsx` keeps a large commented TradingView embed before the active widget; `components/Dashboard.jsx` has a large commented grid layout — ignore, don't re-enable both.
