# WEBD/SRC/COMPONENTS KNOWLEDGE BASE

**Why this file:** score 8 — 17 components + barrel; landing-page domain separate from the dashboard.

## OVERVIEW
Landing page (`/`) marketing sections and shared widgets rendered by `../App.jsx`; Tailwind-only, no MUI, no data fetching.

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| Section order | `../App.jsx` | Navbar → Hero → Stats → Business → Billing → CardDeal → Testimonials → Clients → CTA → Footer |
| Barrel exports | `index.js` | Navbar, Billing, Business, CardDeal, Research, Clients, CTA, Query, Button, Stats, Footer, Testimonials, Hero |
| Nav/auth | `Navbar.jsx` | links from `../constants`; Auth0 login/logout via `useAuth0`; mobile menu; `navigate("./dashboardv2")` relative-path bug |
| Hero/CTA | `Hero.jsx`, `GetStarted.jsx`, `Button.jsx` | Lottie hero animation (`../assets`), scroll-to-top link, CTA button |
| Feature sections | `Business.jsx`, `Testimonials.jsx`, `FeedbackCard.jsx` | data from `features`/`feedback` in `../constants` |
| Lottie sections | `Billing.jsx`, `CardDeal.jsx`, `CTA.jsx` | import large JSON animations from `../assets` |
| Social proof | `Clients.jsx`, `Stats.jsx`, `Footer.jsx` | `clients`/`stats`/`footerLinks`/`socialMedia` constants |
| Loader | `Loading.jsx` | HashLoader; also used by `AppRoutes.jsx` and `MainDashboard/pages/Profile.jsx` |
| Extra sections | `Research.jsx`, `Query.jsx` | barrel-exported but NOT composed in `App.jsx` |

## CONVENTIONS
- Default-export arrow-function components; 2-space indentation.
- Tailwind utility classes; shared tokens from `../style` (`styles.paddingX`, `styles.boxWidth`, `layout.section`, `layout.sectionInfo`).
- Copy/content arrays from `../constants/index.js`; images/Lottie JSON from the `../assets` barrel (`import { logo, robot } from "../assets"`); style import is `import styles from "../style"`.
- Use `Button` for CTAs (props: `label`, `styles`, `onClick`); `FeedbackCard`/`GetStarted` are internal children, not in the barrel.

## ANTI-PATTERNS
- Don't confuse with `WebD/src/MainDashboard/components/` — the dashboard tree has its own `Navbar`, `Footer`, `Header`, `Button`, and a different layout/theme.
- `Research.jsx` and `Query.jsx` are barrel-exported but unused by `App.jsx`; check references before editing.
- `Navbar.jsx` calls `useAuth0`/`useNavigate` — rendering it outside `Auth0Provider`/`Router` crashes.
- Large Lottie JSON files in `../assets` are imported as modules; don't inline-copy them into components.
- No tests or lint config; verify visual changes with `yarn dev` (Vite :5173).
