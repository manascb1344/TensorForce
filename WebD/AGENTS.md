# WEBD KNOWLEDGE BASE

**Why this file:** score 10 — active frontend project (Vite/React); build config and dependency hygiene, distinct from `src/`.

## OVERVIEW
TensorForce frontend: Vite 5 + React 18 SPA (JavaScript/JSX, no TypeScript), Tailwind 3.4, Auth0, MUI 6 + styled-components isolated to two files; deployed on Vercel with an SPA rewrite.

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Scripts/deps | `package.json` | `dev: vite`, `build: vite build`, `preview`, `clean-start`; `"type": "module"` |
| Build config | `vite.config.js` | only `@vitejs/plugin-react`; no aliases/proxy/base |
| Tailwind theme | `tailwind.config.cjs`, `postcss.config.cjs` | `darkMode: "class"`; custom screens `xs 480 … xl 1700`; fonts display/body/poppins; `mode: "jit"` leftover |
| HTML shell | `index.html` | `<div id="root">`, loads `/src/main.jsx`; favicon path `./public/favicon.ico` is wrong for Vite |
| Deploy rewrite | `vercel.json` | `/(.*)` → `/` for client routes |
| Env contract | `../.env`, `../.env.example` | tracked at repo root; Vite reads `import.meta.env.VITE_*` |
| Source architecture | `src/` | see `src/AGENTS.md`; landing `src/components/`, dashboard `src/MainDashboard/` |

## CONVENTIONS
- Run from `WebD/`: `yarn install`, `yarn dev` (Vite default port 5173 — README incorrectly says 3000), `yarn build` → `dist/`.
- Vite env: only `VITE_*` is exposed and it is compiled into the client bundle. Client code reads only public values such as `VITE_API_BASE_URL`, `VITE_AUTH0_*`, and EmailJS public IDs; Alpaca trading/data calls and market data (Finnhub/FMP/sentiment) are proxied by the backend. The client API layer is `src/lib/api.js`, a barrel over split modules in `src/lib/api/` (`backendRequest` in `client.js` handles Bearer auth; `backend.js` includes the `POST /api/dashboard` aggregate via `getDashboard`). EmailJS public IDs are the documented browser exception. There is no `SENTIMENT_API_URL` and no `fmpSentiment` client call; sentiment comes from the backend proxy.
- Styles: Tailwind utilities primary; global CSS in `src/index.css`, `src/MainDashboard/App.css` (both declare `@tailwind` directives), `src/MainDashboard/pages/styles.css`, `CompanyFinancials/components/a.css`. MUI only in `pages/Profile.jsx` + `components/QuickTrade.jsx`; styled-components only in `QuickTrade.jsx`.
- SPA routing: add landing-level routes in `src/AppRoutes.jsx`, dashboard routes in `src/MainDashboard/Dashv2.jsx`; Vercel rewrite handles deep links.
- Use yarn per README/contributing; `WebD/` has both `yarn.lock` and `pnpm-lock.yaml`.

## ANTI-PATTERNS
- Neither `node_modules` nor a test/lint/typecheck script exists — don't assume deps are installed or a build check exists.
- Imported but undeclared packages: `ag-grid-community` (CSS in Orders/Positions/SentimentPage), `tippy.js` (CSS in Navbar/Sidebar/ThemeSettings), `react-bootstrap` + `apisauce` (dead CompanyFinancials files), `react-ts-tradingview-widgets` (commented in Chart). Add declarations before using.
- Declared but unused (~16): `@emotion/core`, `@emotion/react`, `@emotion/styled`, `@million/lint`, `@mui/x-data-grid`, `@tanstack/react-table`, `cal-heatmap`, `emailjs`, `localforage`, `lodash`, `match-sorter`, `prop-types`, `react-table`, `sort-by`, `typescript`, `@types/react*`, `apexcharts`.
- Version skew: `@mui/material ^6.0.2` with `@mui/icons-material ^5.15.13`.
- `clean-start` script mixes `yarn install`, CRA cache cleanup and `npm run dev --reset-cache` (stale CRA flags).
- Legacy configs/dirs: root `../craco.config.js` and root `../package.json` are unused; `WebD/backup/` is an empty untracked skeleton — ignore both.
- Never treat `VITE_*` values as secret: anything compiled into the browser bundle is public; keep server secrets and Alpaca data keys on the backend.
- `src/MainDashboard/material.css` is a 3.4 MB single-line minified Syncfusion theme imported globally by `Dashv2.jsx`; don't edit or expand it.
- Tailwind dynamic class interpolation (`text-${...}`, `w-${...}`) appears in `MainDashboard/components/Button.jsx`, `pages/Dashboard.jsx`, `components/RecentTrnx.jsx` — JIT will not generate those classes.
- `.env` is not gitignored; `VITE_AUTH0_*` values are documented in root `.env.example`.
