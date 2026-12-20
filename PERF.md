# TensorForce performance log

Target: Lighthouse Performance 100 on mobile and desktop against a production build (or the deployed URL), with the visual design unchanged and Accessibility, Best Practices and SEO no lower than baseline.

## Baseline (2026-12-20, before any site change)

Captured against the local production build (`WebD/dist`, served with brotli/gzip, immutable asset caching and SPA fallback to mimic Vercel) at `http://127.0.0.1:4173/`. Site commit at baseline: `69dc9b4` (origin/main; local main fast-forwarded from `2c3b585` when the remote advanced during setup, public page design unchanged).

### Design lock

`design-lock.spec.ts` covers `/`, `/login`, `/contact` at 390x844 and 1440x900 (all public key pages; `/dashboardv2` redirects to `/login` when signed out). Baseline snapshots recorded with `--update-snapshots` and verified with a clean run: **6/6 passed**. No masks or excluded elements.

Snapshots: `design-lock.spec.ts-snapshots/`.

### Full Lighthouse report (mobile, all categories)

Lighthouse `13.9.1`, `.lh/baseline-full.json`:

| Category | Score |
| --- | --- |
| Performance | 47 |
| Accessibility | 100 |
| Best Practices | 96 |
| SEO | 100 |

Metrics: FCP 1.57 s, LCP 4.35 s, TBT 6.65 s, CLS 0.0002, SI 7.61 s, TTFB 0.62 s.

Best Practices 96 was caused by two 404s in the local preview for Vercel-injected routes `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js` (the deployed Vercel site serves both 200). The local preview server now serves the real production scripts for those routes so local Best Practices matches production.

### `./lh.sh` baseline medians (local production build)

- mobile median: **34** (runs: 34, 39, 34)
- desktop median: **46** (runs: 50, 46, 43)

The shared 2-vCPU environment had heavy external CPU load/steal and another project's test worker running during these runs, so absolute numbers vary a lot between runs (main-thread timings are inflated by host scheduling). The largest baseline opportunities reported by Lighthouse mobile:

- `mainthread-work-breakdown` (TBT): 35-47 s inflated in worst runs / 6.6 s in the low-load full report; 522 kB raw / 145 kB brotli JS bundle (single entry chunk), 92 kB unused JS estimated.
- `server-response-time` / `document-latency-insight`: local server cold/wake latency and extra connection latency.
- `render-blocking-insight`: Google Fonts CSS (1.5 kB) and app CSS (8.2 kB) block rendering.
- `unused-javascript`: single 522 kB entry chunk ships dashboard/auth code to the landing page.
- `image-delivery-insight`: 92 kB PNG hero at 1440x900 shown at 380px CSS width on mobile; browser cannot discover it until React renders.
- `lcp-discovery-insight`: LCP hero image is not discoverable in the initial HTML (client-rendered SPA).
- `lcp-breakdown-insight`: LCP is the hero image; TTFB plus ~2.5 s resource load delay (waiting for JS to render the img), then ~1 s element render delay.

## Stack research (exact versions from `WebD/yarn.lock`)

- Vite **5.4.21** with `@vitejs/plugin-react` **4.7.0** (Vite 5 docs apply; mode/build config is Vite 5, not newer Vite docs).
- React **18.3.1**, React DOM **18.3.1**, React Router DOM **6.30.6**, `@auth0/auth0-react` **2.31.0**, `react-icons` **5.7.0**, `react-toastify` **10.0.6**, `@vercel/analytics` **1.6.1**, `@vercel/speed-insights` **1.3.1**, Tailwind CSS **3.4.19**.
- Host: Vercel static SPA deployment with `vercel.json` rewrite `/(.*) -> /`.

Official docs read and what applies:

- Vite 5 — Building for Production: https://v5.vite.dev/guide/build.html — production `vite build` uses Rollup; chunking is configured with `build.rollupOptions.output.manualChunks`; build optimization behavior is automatic.
- Vite 5 — Features / Build Optimizations: https://v5.vite.dev/guide/features.html — Vite automatically emits modulepreload directives for entry chunks and direct imports, splits CSS per async chunk, and rewrites dynamic import preloads. Static asset handling and public directory rules apply. Dynamic imports split async chunks; these are the built-in options to use before hand-rolled hacks.
- Vercel — Vite on Vercel: https://vercel.com/docs/frameworks/frontend/vite — Vite static assets are built to `dist`; SPA deep links use the `vercel.json` rewrite; Vite `VITE_*` env vars are build-time public values.
- Vercel — Web Analytics quickstart: https://vercel.com/docs/analytics/quickstart — `@vercel/analytics` is the documented React integration; the deployed site serves `/_vercel/insights/script.js` from Vercel.
- Vercel — Speed Insights (package): `@vercel/speed-insights` injects `/_vercel/speed-insights/script.js` from Vercel; both scripts are first-party on the deployed site.

## Loop log

