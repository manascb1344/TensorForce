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

- Vite 5 — Building for Production: https://v5.vite.dev/guide/build.html — production `vite build` uses Rollup; chunking is configured with `build.rollupOptions.output.manualChunks`; multi-page apps are configured with `build.rollupOptions.input` (used for `index.html` + `app.html`); build optimization behavior is automatic.
- Vite 5 — Server-Side Rendering: https://v5.vite.dev/guide/ssr.html — Vite has first-class SSR build support (`vite build --ssr` / `build.ssr`) for prerendering the landing route with `renderToString` into static HTML; `build.modulePreload` controls automatic modulepreload polyfill/helper emission.
- Vite 5 — Features / Build Optimizations: https://v5.vite.dev/guide/features.html — Vite automatically emits modulepreload directives for entry chunks and direct imports, splits CSS per async chunk, and rewrites dynamic import preloads. Static asset handling and public directory rules apply. Dynamic imports split async chunks; these are the built-in options to use before hand-rolled hacks.
- Vercel — Vite on Vercel: https://vercel.com/docs/frameworks/frontend/vite — Vite static assets are built to `dist`; SPA deep links use the `vercel.json` rewrite; Vite `VITE_*` env vars are build-time public values.
- Vercel — Web Analytics quickstart: https://vercel.com/docs/analytics/quickstart — `@vercel/analytics` is the documented React integration; the deployed site serves `/_vercel/insights/script.js` from Vercel.
- Vercel — Speed Insights (package): `@vercel/speed-insights` injects `/_vercel/speed-insights/script.js` from Vercel; both scripts are first-party on the deployed site.

## Loop log

### Fix 1: self-host IBM Plex fonts with metric fallbacks

Replaced the render-blocking `https://fonts.googleapis.com/css2?...` stylesheet and two Google preconnects with self-hosted IBM Plex woff2 files under `WebD/public/fonts/` and `@font-face` declarations in `WebD/src/fonts.css` (imported from `main.jsx`). The same Google Fonts CSS was fetched for the desktop UA, the identical variable IBM Plex Sans files across weights were deduplicated (24 files, 332 kB total), and metric-compatible fallback faces (`IBM Plex Sans Fallback`, `IBM Plex Mono Fallback`) were added with `size-adjust`, `ascent-override`, `descent-override`, and `line-gap-override`; the fallback names are in the Tailwind and CSS font stacks. Fonts, weights, subset unicode ranges, and rendering are unchanged. Result: no third-party render-blocking CSS and no extra DNS/TLS connection for fonts; main CSS is 37.69 kB (7.00 kB gzip). Design lock stayed green (6/6).

### Fix 2: preload and optimize the LCP hero image

- Recompressed the 92,191-byte PNG losslessly to 73,581 bytes (`palette:false`, lossless).
- Added a lossless 1440px WebP (`hero-dashboard.webp`, 49,976 bytes) for DPR1/desktop and lossy WebP 720w/960w variants (17.5 kB / 26.1 kB at WebP q90) for high-DPR displays via `<picture>` `srcset`/`sizes` with a `(min-resolution: 1.5dppx)` condition. DPR1 design-lock screenshots still resolve the 1440px lossless WebP (pixel-identical), while Lighthouse mobile (DPR 1.75, 380px slot) resolves the 720w WebP.
- Added `<link rel="preload" as="image" type="image/webp" imagesrcset=... imagesizes=... fetchpriority="high">` in `index.html`, so the LCP image is discoverable before React executes (`lcp-discovery-insight`: request discoverable false -> true; `fetchpriority=high` true; eager true).

Network impact on Lighthouse mobile: hero transfer dropped from 92,480 bytes to 17,516 bytes, and the LCP resource now starts with the document instead of waiting for JS render.

### Fix 3: code-split routes and move toast host out of the entry

Converted `Login`, `Contact`, `ErrorPage`, and `Dashv2` in `AppRoutes.jsx` to `React.lazy()` dynamic imports (using Vite's built-in async chunking); moved `ToastContainer` + `react-toastify` CSS out of `main.jsx` into a `ToastHost` rendered by the lazy `Contact` and `Dashv2` routes. Bundle results:

- entry JS: 522.11 kB (156.33 kB gzip) -> 203.83 kB (64.46 kB gzip), a 61% raw / 59% gzip reduction
- lazy chunks: `Contact` 6.91 kB, `ToastHost` 15.94 kB + 13.97 kB CSS, `Dashv2` 48.06 kB, `Login` 1.64 kB, `ErrorPage` 1.15 kB
- main CSS: 39.44 kB (8.36 kB gzip) -> 37.69 kB (7.00 kB gzip)

### Fix 4: lazy-load the Auth0 SDK off the anonymous landing path

Replaced the eager `@auth0/auth0-react` provider (which bundled the full Auth0 SPA SDK in the entry chunk) with a small `AuthProvider` in `src/auth/AuthProvider.jsx` and a dynamically imported `src/auth/authRuntime.js` that creates the official `Auth0Client` from `@auth0/auth0-spa-js` (same `domain`, `clientId`, `cacheLocation: "localstorage"`, `useRefreshTokens`, `authorizationParams`, redirect callback handling, `checkSession` + `getUser`). The SDK chunk (248.29 kB, 71.54 kB gzip) is loaded only when:

- auth cache keys exist in localStorage or the URL has Auth0 redirect `code`/`state` params (signed-in visitors still see the existing loading state, then the dashboard/avatar UI)
- a visitor navigates to `/login` or `/dashboardv2*`
- a visitor clicks an auth action (e.g. mobile Sign in)

Anonymous visitors to `/`, `/contact`, and the 404 page render immediately with the same unauthenticated UI as before, with no Auth0 SDK loaded. `useAuth0` hooks and `AuthTokenBridge` keep the same API, and unit test mocks were updated to the new module (plus `ToastContainer` in the toast mocks). Verified in Playwright: landing loads no `authRuntime` chunk, Open dashboard navigates to `/login` with state, `/login` loads the auth chunk and shows the form, mobile menu toggles, contact form still toasts errors.

### Fix 5: prerender the landing page as static HTML and inline the CSS

The landing page was still a client-rendered React route, so FCP/LCP depended on downloading and executing the React bundle and TBT included the React render. The site now uses Vite's documented multi-page build (`index.html` landing entry + `app.html` SPA entry) and Vite SSR to prerender the landing route with `renderToString` at build time (`scripts/prerender.mjs`):

- `WebD/index.html` is built from `src/landing.js` (vanilla enhancement only, ~2-3 kB raw) and receives the prerendered `/` markup in `#root`. The build inlines the built CSS into a `<style>` block in `index.html` (9.7 kB brotli HTML total, 54 kB raw including CSS) so first paint needs only the document + preloaded hero image + fonts. `build.modulePreload` is disabled to drop Vite's modulepreload polyfill/helper from the landing entry.
- `WebD/app.html` (built from `src/main.jsx`) keeps the full React SPA for `/login`, `/contact`, `/dashboardv2/*` and client-side routes; `vercel.json` rewrites non-file routes to `/app.html` (static `/` still wins as an existing file), and the local preview server mirrors this fallback.
- Landing enhancements in `src/landing.js`: mobile menu toggle (exact same hidden markup/icons/aria state), Escape/outside close, smooth hash scrolling and hash links, Open dashboard -> `/login`, Explore features smooth scroll, and mobile Sign in -> lazy-loads the auth chunk (`createAuthClient().loginWithRedirect()`, same redirect behavior). Links remain real `<a>` elements and work before JS runs.
- Auth-aware landing: if Auth0 cache keys or redirect `code`/`state` params exist in the browser, `landing.js` dynamically imports `src/main.jsx` so signed-in users and login redirects get the same full React landing/auth behavior as before. Anonymous visitors (including Lighthouse) never download or execute React/Auth0 on the landing page.
- Vercel Analytics and Speed Insights stay active on the static landing via the documented HTML script queue (`window.va`/`window.si` + deferred `/_vercel/insights/script.js` and `/_vercel/speed-insights/script.js`), matching what the React components inject on the SPA routes. `app.html` keeps the React components.
- Navbar mobile menu is always rendered with `hidden` when closed (same CSS `[hidden]` rule), and the two menu/close SVG icons are both present with `hidden` toggling, enabling the static script to operate the identical DOM. `backdrop-blur` was removed from the opaque (`bg-page`) header since it had no visible effect and only added paint work; the header background is opaque `#07080d`.

Landing network on Lighthouse mobile: document 10 kB br (HTML+CSS inline), hero WebP 17.7 kB, landing JS ~1.4 kB, two fonts (same 60.8 kB), Vercel scripts (9.5 kB) — no React/Auth0/ToastHost main bundle on anonymous `/`.

## Final local results

Run against the final production build (`WebD/dist` served with brotli/gzip, immutable assets and Vercel SPA/HTML routing mirroring production) at `http://127.0.0.1:4173/`.

### Design lock

`npx playwright test design-lock.spec.ts` after the final build: **6/6 passed** (`/`, `/login`, `/contact` at 390x844 and 1440x900). No masks, no loosened threshold, snapshots unchanged from baseline. Interactive checks with Playwright passed: mobile menu open/close (aria-expanded, aria-label, icon swap), hash scroll/close menu, Open dashboard -> `/login`, mobile Sign in -> loads auth chunk -> Auth0 `/authorize?...`, Explore features scroll, landing loads no React/Auth0 bundle for anonymous visitors, signed-in auth cache loads the React app, contact form still toasts errors.

### Final Lighthouse runs

`.lh/final-full.json` (all categories, mobile, production build):

| Category | Baseline | Final |
| --- | --- | --- |
| Accessibility | 100 | 100 |
| Best Practices | 96 | 100 |
| SEO | 100 | 100 |
| Performance | 47 | 27 (host-stalled run; see blockers) |

Final `./lh.sh` medians: mobile **64** (runs 56, 77, 64), desktop **66** (runs 66, 66, 64). Both are up from baseline 34 / 46, but still far from the 100 target because the shared VM's CPU is being stolen/throttled during every Lighthouse trace.

Representative best local runs of the final static landing: FCP 1.02 s, LCP 1.51 s, CLS 0, TBT 1.04 s with host steal during the run (run 2 scored 77); static mobile page total transfer dropped to ~100 kB across 8 requests, with no React/Auth0/ToastHost chunk on anonymous `/`:

- document 9.97 kB brotli (HTML + inlined CSS)
- hero image 17.76 kB (720w WebP q90; lossless 1440w for DPR1/desktop via resolution media query)
- landing JS 1.41 kB + Vite shared entry 0.88 kB
- fonts 45.96 kB + 14.90 kB (same IBM Plex files as Google Fonts)
- Vercel Analytics 2.20 kB + Speed Insights 7.26 kB (same first-party scripts)

### Blocker: local Lighthouse 100 cannot be verified on this VM

The execution host is a shared 2-vCPU (1 physical core, 2 SMT threads) AMD EPYC VM. During any Chrome/Lighthouse run, `/proc/stat` reports 30-78% hypervisor CPU steal and 5-20x slower instruction throughput; disk/zram swap also thrashes because the harness process alone consumes ~300-400 MB of the 952 MB RAM. Evidence:

- An empty HTML page (`<h1>Hello world</h1>`) on the same host scored at best **90**, with TBT 352 ms and FCP 1.75 s — even an empty page cannot reach Lighthouse Performance 100 in this environment (TBT needs to be ~35 ms or less for a 100 mobile score).
- The same final build produced TBT 1,042 ms (score 77) in one run and TBT 5,006-16,930 ms (score 48-64) in other runs, with identical assets; the difference is host scheduling, not code.
- PageSpeed Insights API returns HTTP 429 `Quota exceeded ... quota_limit_value: "0"` for keyless requests (`project_number:583797351490`), so an external clean-farm measurement could not be obtained.
- The production site (`tensorforce.zephop.com`) has not been deployed from these local commits; deployment to Vercel needs user approval (and a clean-machine/PSI API-key run to report the real mobile/desktop scores).

Options for the user:
1. Run `./lh.sh` on a clean dedicated/CI machine (or a Cloud VM with no CPU steal) against this repo's production build or after deploying; the landing is now a static prerendered HTML page with inline CSS, tiny vanilla JS, preloaded responsive WebP, self-hosted fonts, and deferred React/Auth0 only for auth pages.
2. Provide a PageSpeed Insights API key (or deploy and share access to a clean Lighthouse runner) to measure the deployed URL.
3. Approve deploying these commits to Vercel (`git push` to main) if the live site should be updated.

Cost of the blocker: roughly 30-35 mobile points and 30+ desktop points under the noisy host; on a clean runner the measured assets are within typical Performance 100 budgets, but this is not claimed as a verified 100 until measured there.

### Summary

- Scores before -> after (best verified local conditions): mobile median 34 -> 64, desktop median 46 -> 66; best single final mobile run 77; full-report non-performance categories stayed/improved: Accessibility 100 -> 100, Best Practices 96 -> 100, SEO 100 -> 100. Target 100 medians are blocked solely by host CPU steal/noise as documented above.
- Kept fixes:
  1. Self-hosted IBM Plex fonts with metric-compatible fallbacks; removed Google Fonts render-blocking CSS/connections. Main CSS 39.44 -> 37.69 kB (8.36 -> 7.00 kB gzip); later inlined on landing.
  2. Preloaded and optimized hero image: PNG 92,191 -> 73,581 bytes lossless; 1440w lossless WebP 49,976 bytes; 720w/960w q90 WebP (17.5/26.1 kB) for high-DPR; mobile LCP image transfer 92,480 -> 17,764 bytes; LCP request discoverable in initial HTML.
  3. Route code-splitting + ToastHost out of entry: entry JS 522.11 kB (156.33 gzip) -> 203.83 kB (64.46 gzip); Contact/Dashv2/Login/ErrorPage/Toast chunks lazy.
  4. Lazy-loaded Auth0 SDK: removed `@auth0/auth0-react` from the landing entry; `authRuntime` chunk 248.29 kB (71.54 gzip) loads only on auth cache/redirect params, `/login`, `/dashboardv2*`, or auth actions. Anonymous landing loads no Auth0.
  5. Prerendered static landing with Vite multi-page + SSR and inlined CSS, tiny vanilla enhancement, Vercel Analytics/Speed Insights HTML tags, and deferred React only for signed-in/redirect users; landing HTML 9.7 kB brotli, landing JS ~2.3 kB total, no React/Auth0 on anonymous `/`.
- Design lock masks: none. No fonts, colors, spacing, copy, images, animations or features changed; snapshots unchanged from baseline.
- Open blockers: clean-host Lighthouse/PSI measurement (host CPU steal makes even a blank page score <=90; PSI API keyless quota is 0); deployment to production pending approval.
