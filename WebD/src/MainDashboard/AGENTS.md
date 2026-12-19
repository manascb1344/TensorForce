# WEBD/SRC/MAINDASHBOARD KNOWLEDGE BASE

**Why this file:** score 9 — 51 source files, 5 subdirs; the dashboard app is a distinct domain with its own routes, state and data sources.

## OVERVIEW
Dashboard SPA mounted at `/dashboardv2/*`: shell (Sidebar/Navbar/ThemeSettings), 10 route views and theme state; data comes from the backend (`/api/alpaca/*`, `/api/market/*`, `/news`, and model/key routes).

## STRUCTURE
```
MainDashboard/
├── Dashv2.jsx      # shell + nested <Routes>; consumes context only (single Auth0Provider lives in src/main.jsx)
├── pages/          # route views: Dashboard, Positions, Orders, News, Heatmap, SentimentPage, Shop, Profile, Contribute (+ index.jsx)
├── components/     # chrome/widgets: Sidebar, Navbar, Header, Footer, Button, ChartsHeader, Cart, UserProfile, ThemeSettings, QuickTrade, MarketSentiment, RecentTrnx, Charts/AreaChart (+ index.jsx)
├── contexts/       # ContextProvider + useStateContext (menu, color, mode, themeSettings, isSubmitted)
├── data/           # dummy.jsx mock grid/theme data + avatar/product images
└── CompanyFinancials/  # self-contained financials sub-app (own AGENTS.md); route /financials
```

## WHERE TO LOOK
| Route | Page | Data source / notes |
|-------|------|---------------------|
| `/`, `/dashboard` | `pages/Dashboard.jsx` | backend `POST /api/dashboard` aggregate via `getDashboard` (account, clock, portfolio history, activities, sentiment); visible error states |
| `/positions` | `pages/Positions.jsx` | backend `/api/alpaca/positions` + `/api/alpaca/account`; DataTable + exposure bars |
| `/orders` | `pages/Orders.jsx` | backend `/api/alpaca/orders?status=all&limit=100`; DataTable |
| `/news` | `pages/News.jsx` | backend `GET /news` |
| `/heatmap` | `pages/Heatmap.jsx` | backend `/api/alpaca/account/portfolio/history`; react-calendar-heatmap |
| `/sentiment` | `pages/SentimentPage.jsx` | backend `/api/market/sentiment` (live Finnhub news sentiment) + `/api/market/fmp/search`; DataTable |
| `/shop` | `pages/Shop.jsx` | backend `/api/fetchModelDetails`, write-only `/api/keys/:email` flags, safe `/api/models/buyers/*` ownership array |
| `/profile` | `pages/Profile.jsx` | Auth0 user + backend write-only `/api/keys/:email` flags (`hasApiKey`/`hasApiSecretKey`), `/api/updateKeys`; MUI. No Avatar component is used here. |
| `/contribute` | `pages/Contribute.jsx` | backend `POST /api/models/add` with status-mapped errors |
| `/financials` | `CompanyFinancials/CompanyFinancials.jsx` | backend `/api/market/finnhub/*`, TradingView, `/api/alpaca/orders`; see `CompanyFinancials/AGENTS.md` |

Supporting widgets: `components/Sidebar.jsx` builds nav from `data/dummy.jsx` `links` (`/dashboardv2/${link.name}`); `components/QuickTrade.jsx` posts Alpaca orders and fetches latest bars; `components/Charts/AreaChart.jsx` uses Alpaca portfolio history; `components/MarketSentiment.jsx` gauge; `components/RecentTrnx.jsx` Alpaca activities.

## CONVENTIONS
- Theme/menu state via `useStateContext()`: `activeMenu`, `currentColor`, `currentMode` (`"Dark"`/`"Light"`), `themeSettings`; `Dashv2` toggles the `dark` class; `localStorage` is written (`themeMode`, `colorMode`) but never read back.
- Alpaca trading/data calls use the `lib/api.js` helpers routed through the backend `/api/alpaca/*` proxy with Bearer auth; no API keys or Alpaca hosts live in components.
- Market data (Finnhub/FMP/sentiment) calls use `lib/api.js` routed through the backend `/api/market/*` proxy with Bearer auth; no private provider keys or provider hosts live in components.
- Backend base URL comes from `VITE_API_BASE_URL` via `lib/api/client.js` (`backendRequest`); components call the `lib/api.js` barrel over `lib/api/*` modules. Canonical errors are `{error}`.
- Icons: `react-icons`; tables: `ag-grid-react` (imports `ag-grid-community/styles/*`); charts: `react-apexcharts`, `react-calendar-heatmap`, `react-gauge-chart`; spinners: `react-spinners`; toasts: `react-toastify`; tooltips: `@tippyjs/react`.
- Indentation: tabs. New pages go in `pages/` and must be added to `Dashv2.jsx` `<Routes>` (and `pages/index.jsx` if using the barrel).

## ANTI-PATTERNS
- `Dashv2.jsx` does not nest an `Auth0Provider`; the single provider is in `src/main.jsx` and `AppRoutes.jsx` guards `/dashboardv2/*` with `ProtectedRoute`. Some components still dereference `user` unguarded.
- Nested `<Route path="/orders">` etc. use absolute paths under the `/dashboardv2/*` wildcard while Sidebar links go to `/dashboardv2/<name>` — routing mismatch.
- `pages/index.jsx` re-exports only Dashboard/Orders/News/Contribute/SentimentPage; Positions/Heatmap/Shop/Profile/CompanyFinancials are imported by path in `Dashv2.jsx`.
- `material.css` (3.4 MB minified Syncfusion) is imported globally in `Dashv2.jsx`; `data/dummy.jsx` is 730 lines of mostly dead Syncfusion demo data (only `links`, `cartData`, `themeColors`, `userProfileData` are used).
- Dynamic Tailwind classes (`text-${...}`, `w-${...}`, `bg-${...}`) break JIT — present in `components/Button.jsx`, `pages/Dashboard.jsx`, `components/RecentTrnx.jsx`; replace with static class maps.
- `currentMode` string is treated as boolean in CompanyFinancials (`Themes.DARK` always); `UserProfile.jsx` destructures `initialState` not exposed by the provider; `RecentTrnx.jsx` reads `pcColor/price` absent from Alpaca activity data.
- `pages/Shop.jsx` and `pages/Profile.jsx` use the write-only key flags and safe buyers ownership array; never expect or render raw key material from these endpoints.
