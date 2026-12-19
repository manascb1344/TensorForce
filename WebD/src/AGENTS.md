# WEBD/SRC KNOWLEDGE BASE

**Why this file:** score 11 — 83 source files, 6 subdirs; entry/routing/auth shell and landing composition live here.

## OVERVIEW
Frontend source root: bootstrap + router, landing page (`App.jsx` + `components/`), and the dashboard app (`MainDashboard/`).

## STRUCTURE
```
src/
├── main.jsx        # createRoot; Auth0Provider(VITE_AUTH0_*) > ContextProvider > BrowserRouter > AppRoutes
├── AppRoutes.jsx   # routes: / (App), /login, /contact, /dashboardv2/* (Dashv2), * (ErrorPage)
├── App.jsx         # landing page composition
├── components/     # landing sections + shared Button/Loading (own AGENTS.md)
├── MainDashboard/  # dashboard app (own AGENTS.md) incl. CompanyFinancials (own AGENTS.md)
├── Login/          # Auth0 login/logout/profile page (/login)
├── constants/      # landing copy: navLinks, features, feedback, stats, footerLinks, socialMedia, clients
├── assets/         # images, Lottie JSONs, barrel index.js
├── routes/Root.jsx # unused duplicate of App.jsx
├── Contact.jsx     # EmailJS form + map (/contact)
├── Dashboard.jsx   # unused legacy auth-sync page (not routed)
├── ErrorPage.jsx   # catch-all 404
├── style.js        # landing Tailwind class tokens (styles, layout)
└── index.css       # Tailwind + landing gradient/heatmap utilities
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Top-level routes | `AppRoutes.jsx` | 5 routes; `/dashboardv2/*` is wrapped in `ProtectedRoute` |
| Auth wiring | `main.jsx` (single provider, env), `AppRoutes.jsx` | One `Auth0Provider` in `main.jsx` from `VITE_AUTH0_*`; `ProtectedRoute` guards `/dashboardv2/*`; `Dashv2.jsx` only consumes context and does not nest a provider |
| Dashboard routes | `MainDashboard/Dashv2.jsx` | nested paths: `/`, `/dashboard`, `/positions`, `/news`, `/orders`, `/profile`, `/sentiment`, `/financials`, `/heatmap`, `/shop`, `/contribute` |
| Global UI/theme state | `MainDashboard/contexts/ContextProvider.jsx` | `useStateContext()`; provider wraps the whole app in `main.jsx` |
| Landing section order | `App.jsx` | Navbar → Hero → Stats → Business → Billing → CardDeal → Testimonials → Clients → CTA → Footer |
| Landing copy | `constants/index.js` | navLinks, features, feedback, stats, footerLinks, socialMedia, clients |
| Landing styles | `style.js`, `index.css` | `styles`/`layout` tokens; gradients; heatmap extras |
| Auth0 login page | `Login/Login.jsx` + buttons | `useAuth0` loginWithRedirect/logout |
| Contact page | `Contact.jsx` | EmailJS `sendForm` with env public IDs (documented exception) + Google Maps iframe |
| Assets | `assets/index.js` | re-exports images from `assets/` |

## CONVENTIONS
- Default-export function components; barrels: `components/index.js`, `MainDashboard/components/index.jsx`, `MainDashboard/pages/index.jsx` (only 5 of 10 pages re-exported).
- Indentation is mixed: 2 spaces in landing (`App.jsx`, `components/`), tabs in `MainDashboard/`.
- Routing with `react-router-dom` v6; navigation uses `<Link>`/`useNavigate`; Vercel rewrite serves deep links.
- Data: components call the `lib/api.js` barrel, which re-exports the split modules in `lib/api/` (`client.js` `backendRequest` adds Bearer auth and refreshes on 401, plus `backend.js`, `market.js`, `alpaca.js`, `errors.js`, `contact.js`, `requestOptions.js`). Canonical backend errors are `{error}`; `lib/api/errors.js` extracts known message keys with an HTML guard. Dashboard home uses `getDashboard` (`POST /api/dashboard`), not separate account/clock/history calls.
- Env: `import.meta.env.VITE_*` only (`VITE_AUTH0_DOMAIN/CLIENT_ID`, `VITE_AUTH0_AUDIENCE/SCOPE`); none are in root `.env`.
- Alpaca trading/data calls go through `backendRequest` to `/api/alpaca/*` with Bearer auth; market data (Finnhub/FMP/sentiment) goes through `/api/market/*` with Bearer auth; dashboard aggregate goes through `POST /api/dashboard`; no private provider keys or hosts live in client code. There is no `SENTIMENT_API_URL` and no `fmpSentiment` helper.
- EmailJS public IDs (`Contact.jsx`) are the documented browser-side public-key exception.
- Landing uses Tailwind tokens + Lottie (`react-lottie`); dashboard uses Tailwind dark palette + ApexCharts, gauge, calendar heatmap, TradingView widget, AG Grid.

## ANTI-PATTERNS
- Dead/duplicate modules: `routes/Root.jsx` = copy of `App.jsx`; `Dashboard.jsx` unrouted; `Login/` duplicates Auth0 buttons elsewhere.
- Same-name components in different trees: `Navbar`, `Footer`, `Button`, `Header` exist in both `components/` and `MainDashboard/components/` — edit the one imported by the right tree.
- No hardcoded provider hosts or private keys in client source: the base URL comes from `VITE_API_BASE_URL` via `lib/api/client.js`. EmailJS public IDs (`Contact.jsx`, `lib/api/contact.js`) are the documented public-key exception; `main.jsx` has commented Syncfusion license code.
- `AppRoutes.jsx` renders a loading state while Auth0 initializes and guards `/dashboardv2/*` with `ProtectedRoute`; some components still dereference `user` without guards, so check them before adding new ones.
- `ContextProvider` writes theme to `localStorage` but never initializes from it; `main.jsx` renders `Analytics`/`SpeedInsights` inside the router.
