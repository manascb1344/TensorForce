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
| Top-level routes | `AppRoutes.jsx` | 5 routes; `/dashboardv2/*` is not guarded |
| Auth wiring | `main.jsx` (provider, env), `AppRoutes.jsx` | `ProtectedRoute` defined but never used; second hardcoded provider in `MainDashboard/Dashv2.jsx` |
| Dashboard routes | `MainDashboard/Dashv2.jsx` | nested paths: `/`, `/dashboard`, `/positions`, `/news`, `/orders`, `/profile`, `/sentiment`, `/financials`, `/heatmap`, `/shop`, `/contribute` |
| Global UI/theme state | `MainDashboard/contexts/ContextProvider.jsx` | `useStateContext()`; provider wraps the whole app in `main.jsx` |
| Landing section order | `App.jsx` | Navbar → Hero → Stats → Business → Billing → CardDeal → Testimonials → Clients → CTA → Footer |
| Landing copy | `constants/index.js` | navLinks, features, feedback, stats, footerLinks, socialMedia, clients |
| Landing styles | `style.js`, `index.css` | `styles`/`layout` tokens; gradients; heatmap extras |
| Auth0 login page | `Login/Login.jsx` + buttons | `useAuth0` loginWithRedirect/logout |
| Contact page | `Contact.jsx` | EmailJS `sendForm` with hardcoded IDs + Google Maps iframe |
| Assets | `assets/index.js` | re-exports images from `assets/` |

## CONVENTIONS
- Default-export function components; barrels: `components/index.js`, `MainDashboard/components/index.jsx`, `MainDashboard/pages/index.jsx` (only 5 of 10 pages re-exported).
- Indentation is mixed: 2 spaces in landing (`App.jsx`, `components/`), tabs in `MainDashboard/`.
- Routing with `react-router-dom` v6; navigation uses `<Link>`/`useNavigate`; Vercel rewrite serves deep links.
- Data: raw `fetch` inline in components (headers repeated); `axios` only in `Dashv2.jsx` + legacy `Dashboard.jsx`.
- Env: `import.meta.env.VITE_*` only (`VITE_AUTH0_DOMAIN/CLIENT_ID`, `VITE_AUTH0_AUDIENCE/SCOPE`); none are in root `.env`.
- Alpaca trading/data calls go through `backendRequest` to `/api/alpaca/*` with Bearer auth; market data (Finnhub/FMP/sentiment) goes through `/api/market/*` with Bearer auth; no private provider keys or hosts live in client code.
- EmailJS public IDs (`Contact.jsx`) are the documented browser-side public-key exception.
- Landing uses Tailwind tokens + Lottie (`react-lottie`); dashboard uses Tailwind dark palette + ApexCharts, gauge, calendar heatmap, TradingView widget, AG Grid.

## ANTI-PATTERNS
- Dead/duplicate modules: `routes/Root.jsx` = copy of `App.jsx`; `Dashboard.jsx` unrouted; `ProtectedRoute` unused; `Login/` duplicates Auth0 buttons elsewhere.
- Same-name components in different trees: `Navbar`, `Footer`, `Button`, `Header` exist in both `components/` and `MainDashboard/components/` — edit the one imported by the right tree.
- Hardcoded external URLs in source: `tensorforce-backend.onrender.com` fallback in `config.js`; EmailJS public IDs (`Contact.jsx`) are the documented public-key exception; `main.jsx` has commented Syncfusion license code.
- `AppRoutes.jsx` has a no-op `isLoading` effect (recursive `setTimeout`, no cleanup) and no route guard; components (`MainDashboard/components/Navbar.jsx`, `UserProfile.jsx`, `pages/Shop.jsx`, `pages/Profile.jsx`) dereference `user` without guards.
- `ContextProvider` writes theme to `localStorage` but never initializes from it; `main.jsx` renders `Analytics`/`SpeedInsights` inside the router.
