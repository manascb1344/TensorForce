# Authentication, Key Storage and Alpaca Proxy

This document covers the Auth0-backed authentication, AES-256-GCM key storage, ownership rules, encrypted-key migration and per-user Alpaca proxy that ship with issue #46.

## Environment variables

Backend server-side variables (never prefix these with `VITE_`; `VITE_*` values are compiled into the browser bundle):

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `AUTH0_DOMAIN` | Production | empty | Auth0 tenant domain, e.g. `tensorforce.us.auth0.com` |
| `AUTH0_AUDIENCE` | Production | empty | Auth0 API identifier used as the JWT `aud` |
| `AUTH0_ISSUER` | No | `https://<AUTH0_DOMAIN>/` | Exact expected JWT `iss`; Auth0 issuers include the trailing slash |
| `AUTH0_JWKS_URI` | No | discovery via issuer | Explicit JWKS URL (used for local JWKS tests and non-discovery setups) |
| `AUTH0_CLAIM_NAMESPACE` | No | empty | Optional namespaced claim prefix, for example `https://app.example.com`. When set, `getIdentity` reads `<namespace>/email` and `<namespace>/email_verified` first, then falls back to the standard claims. Empty uses the standard claims only. |
| `MARKET_CACHE_TTL_MS` | No | `30000` | TTL in milliseconds for successful Finnhub/FMP `GET` responses from the market proxy (bounded by `CACHE_MAX_ENTRIES`, default `200`). Errors and the sentiment `POST` are never added to the market cache. Sentiment has a separate 60 second cache. |
| `AUTH_REQUIRED` | No | `false` outside production | Set to `true` to enforce JWTs outside production |
| `API_KEY_ENCRYPTION_KEY` | Production | empty | 32-byte key as strict base64 or 64-char hex (generate with `openssl rand -base64 32`) |
| `API_KEY_ENCRYPTION_KEY_ID` | No | `v1` | Key id embedded in encryption envelopes |
| `ALLOW_LEGACY_PLAINTEXT_KEYS` | No | `true` outside production, `false` in production | Temporarily allow reading legacy plaintext keys during migration |
| `ALPACA_PAPER` | No | `true` | `false` opts in to live trading and must be set deliberately |
| `CORS_ORIGINS` | Production | empty | Comma-separated exact origins; production refuses to start when empty |
| `ALPACA_API_KEY` / `ALPACA_API_SECRET` | No | empty | Server-side legacy/global Alpaca trading client (dev legacy only) |
| `APCA_API_KEY_ID` / `APCA_API_SECRET_KEY` | No | empty | Server-side Alpaca market-data credentials (`/news`, `/api/alpaca/bars/:symbol`) |
| `FINNHUB_API_KEY` | No | empty | Server-side Finnhub key for `/api/market/finnhub/*` and live news sentiment for `/api/market/sentiment`; returns `503` when unset |
| `FMP_API_KEY` | No | empty | Server-side Financial Modeling Prep key for `/api/market/fmp/*`; returns `503` when unset |
| `UPSTREAM_TIMEOUT_MS` | No | `8000` | Per-request timeout for Finnhub and FMP upstream calls |

`NODE_ENV=production` always enforces authentication. There is no bypass flag (`AUTH_DISABLED` is not supported). Production startup throws a configuration error when `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, a valid `API_KEY_ENCRYPTION_KEY` or `CORS_ORIGINS` is missing.

## Auth0 setup

1. Create an Auth0 API with an identifier equal to `AUTH0_AUDIENCE` (for example `https://tensorforce-api`).
2. Define the scopes the frontend will request (for example `read:keys`, `write:keys`, `trade:write`, `admin:models`).
3. Configure the SPA to request the API audience and scopes from `getAccessTokenSilently({ authorizationParams: { audience, scope } })` and send `Authorization: Bearer <access_token>`.
4. Auth0 access tokens do not include `email` by default. Add an Auth0 Action (post-login) that sets custom `email` and `email_verified` claims on access tokens for this audience, either as standard claims or under the namespace in `AUTH0_CLAIM_NAMESPACE` (for example `https://app.example.com/email`). The Auth0 Action is a prerequisite: without it, access tokens carry no email and the backend cannot link by email. When `AUTH0_CLAIM_NAMESPACE` is set, the backend reads the namespaced claims first and falls back to the standard claims. When empty, it uses the standard claims. The backend only trusts the token email when `email_verified !== false`.
5. `sub` is the primary identity. The backend links it to `user[].auth0Sub`; a token email is used only when verified.

JWT validation uses `express-oauth2-jwt-bearer@^1.11.0`, which verifies RS256 signatures, the exact issuer (trailing slash matters), the audience and expiration. Tokens with `alg: none`, HS256, wrong audience, wrong issuer or expired timestamps are rejected with `401 {"error":"Unauthorized"}` and a `WWW-Authenticate` header when present.

### WebD client configuration

The SPA reads `VITE_AUTH0_AUDIENCE` (must match the server `AUTH0_AUDIENCE`) and optional `VITE_AUTH0_SCOPE` (default `openid profile email`; add custom API scopes only when the Auth0 API defines them). `Auth0Provider` receives both through `authorizationParams`, and the client calls `getAccessTokenSilently()` without a per-call audience override, refreshing once with `cacheMode: "off"` on a backend `401 {"error":"Unauthorized"}` challenge before falling back to `loginWithRedirect`. Backend requests carry `Authorization: Bearer <access_token>`; third-party origins (EmailJS) never receive the token, and market data is fetched only through the backend `/api/market/*` proxy. The Auth0 post-login Action adding verified `email` / `email_verified` claims remains a tenant prerequisite for new-user provisioning. When `VITE_AUTH0_AUDIENCE` is empty, the client does not request or attach a token (dev legacy compatibility only).

### EmailJS public-key exception

EmailJS is the one documented third-party browser-side exception. `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID` and `VITE_EMAILJS_PUBLIC_KEY` are designed to be public browser identifiers (analogous to a form action URL) and remain in the Vite build. They grant no server-side data access; abuse and origin control rely on the EmailJS dashboard domain allowlist, template validation and rate limits, which are operational controls rather than client secrets. Never put private provider keys (Finnhub, FMP, Alpaca, Auth0 client secrets) in `VITE_*` variables.

## Authentication modes

- **Production (`NODE_ENV=production`)**: every protected route requires a valid bearer token. Anonymous requests receive `401`.
- **Non-production (`NODE_ENV=development` or unset) with `AUTH_REQUIRED=false`**: requests without an `Authorization` header fall through to the legacy email-based behavior so the current frontend keeps working locally. A request that does include an `Authorization` header is still verified and treated as an authenticated request.
- **`AUTH_REQUIRED=true` outside production**: identical to production enforcement and useful for local-JWKS testing.

Protected routes: `/api/createUser`, `/api/authenticate`, `/api/models/add`, `/api/models/buyers/add/:model_id`, `/api/models/buyers/:model_id`, `/api/add-transaction/:userId`, `/api/updateKeys`, `/api/keys/:email`, `/fetchAlpacaData`, everything under `/api/alpaca/*`, and everything under `/api/market/*`, and `POST /api/dashboard`. Public routes remain `/health`, `/ready`, `/metrics`, `/api/fetchModelDetails` and `/news`.

## Key encryption

- Algorithm: AES-256-GCM with a random 12-byte IV per encryption and a 16-byte authentication tag.
- Envelope format: `tfk:v1:<keyId>:<ivB64>:<tagB64>:<ciphertextB64>`.
- AAD binds ciphertext to the owner and field:
  - User keys: `user:<user_id>:apiKey` and `user:<user_id>:apiSecretKey`
  - Buyer legacy keys: `buyer:<model_id>:apiKey`
- Tampered envelopes, wrong keys, wrong AAD and malformed envelopes fail closed with a generic error.
- `secretFingerprint(value, key)` is a deterministic HMAC-SHA256 hex digest stored as `apiKeyFingerprint` for deduplication without storing the secret.
- `GET /api/keys/:email` returns write-only status flags `{success:true, hasApiKey, hasApiSecretKey}` only to the authenticated owner, with `Cache-Control: no-store`. Raw key values are never returned in either auth or legacy mode.
- Every non-2xx JSON error response uses the canonical envelope `{ error: "<message>" }` from `backend/error-response.js` (`sendError`). Auth failures keep `401 {"error":"Unauthorized"}`. Successful 2xx bodies are unchanged.
- In non-production, key writes without a configured `API_KEY_ENCRYPTION_KEY` return `503`; plaintext is never written silently. Production refuses to start without a valid key.
- `ALLOW_LEGACY_PLAINTEXT_KEYS=false` rejects reading legacy plaintext values; keep the default (`true` outside production) only until migration completes.

### Ownership rules

| Route | Rule |
| --- | --- |
| `GET /api/keys/:email` | Auth required in auth mode. Owner only via `auth0Sub` + verified email match; mismatch/unverified `403`; missing `404`; `Cache-Control: no-store`. Returns `{success:true, hasApiKey, hasApiSecretKey}` booleans only; no plaintext key material in auth or legacy mode. |
| `PUT /api/updateKeys` | Auth required in auth mode; body email must match token/user (`403` otherwise); keys must be non-empty strings <= 512 chars; encrypted with user-field AAD; no secret echoed. Dev legacy keeps body-email behavior and validation. |
| `POST /api/authenticate` | Auth mode: look up by `auth0Sub` first; link an existing user only when token email is verified; same email bound to a different `sub` returns `409`; body email mismatch returns `403`; unknown user with no email claim returns `400 {"error":"Email claim required"}`. Returns `200 {"success":true,"message":"Authentication Successful"}` for existing and created users. Dev legacy: email lookup first (no duplicate-email 500), optional key verification via decrypt + `timingSafeEqual` (mismatch `401`), create when absent, encrypt new keys. |
| `POST /api/createUser` | Auth required in auth mode; normalized email; duplicate email/sub returns `409`. |
| `POST /api/add-transaction/:userId` | Auth + ownership; allowlisted fields (`model_id` positive int, `amount` finite, `transaction_type` `buy`/`sell`, optional valid `transaction_date`); `400` invalid, `403` not owner, `404` missing. |
| `POST /api/models/add` | Auth required in auth mode; `model_name` non-empty and `price` finite >= 0. |
| `POST /api/models/buyers/add/:model_id` | Auth mode derives buyer keys from the authenticated user's stored keys, rejects credential fields in the body, dedupes by email/fingerprint (`409`), stores `{email?, apiKeyFingerprint, purchasedAt}` without secrets, `409` when the user has no stored keys. Dev legacy accepts body keys, stores encrypted `apiKey` + fingerprint (never `apiSecretKey`). |
| `GET /api/models/buyers/:model_id` | Auth mode returns the safe ownership array `[{ owned: true }]` when the caller owns the purchase, otherwise `[]`; never returns other buyers' credentials or any key material. Legacy mode returns one `{ owned: true }` entry per stored buyer, also with no key material. `Cache-Control: no-store`. |
| `GET /fetchAlpacaData` | Auth mode uses the caller's stored keys; dev legacy keeps the server-side Alpaca client. |
| `/api/alpaca/*` | Always requires authentication and the caller's stored keys (`409` when missing); never accepts credential, email or userId overrides. |

## Alpaca proxy endpoints

All endpoints require a valid bearer token even in development. Upstream failures return a generic `502 {"error":"Alpaca request failed"}`; logs record only status/code and never headers, bodies or keys. Validation failures return `400` without calling Alpaca.

| Method and path | Behavior |
| --- | --- |
| `GET /api/alpaca/account` | `getAccount()` with the caller's decrypted keys |
| `GET /api/alpaca/clock` | `getClock()` |
| `GET /api/alpaca/positions` | `getPositions()` |
| `GET /api/alpaca/orders` | `getOrders()` with sanitized `status` (`open`/`closed`/`all`), `limit` (1-500), `direction` (`asc`/`desc`) and comma-separated `symbols` |
| `POST /api/alpaca/orders` | Strict allowlist: `symbol` (`^[A-Z][A-Z0-9.-]{0,9}$`), `side` (`buy`/`sell`), `type` (`market`/`limit`/`stop`/`stop_limit`), `time_in_force` (`day`/`gtc`/`opg`/`cls`/`ioc`/`fok`), exactly one of positive finite `qty`/`notional`, `limit_price` required for `limit`/`stop_limit`, `stop_price` required for `stop`/`stop_limit`; calls `createOrder(order)` |
| `DELETE /api/alpaca/orders/:orderId` | `cancelOrder(orderId)` with validated id |
| `GET /api/alpaca/account/portfolio/history` | `getPortfolioHistory()` with sanitized `period`, `timeframe`, `date_start`, `date_end`, `extended_hours` |
| `GET /api/alpaca/account/activities` | `getAccountActivities()` with sanitized activity types, date range, direction and pagination |
| `GET /api/alpaca/bars/:symbol` | Server-side market data only: validates symbol and calls `https://data.alpaca.markets/v2/stocks/<symbol>/bars/latest?feed=iex` with `APCA_API_KEY_ID` / `APCA_API_SECRET_KEY` (503 when absent); caller trading keys are never sent |

The injectable `alpacaFactory` defaults to `new Alpaca({ keyId, secretKey, paper: ALPACA_PAPER })`. `ALPACA_PAPER` defaults to `true`; setting it to `false` enables live trading and must be an explicit, documented operator choice.

## Market data proxy

All `/api/market/*` endpoints are mounted behind `requireAuth`. Private Finnhub and FMP keys stay on the server; the client never receives them. Successful Finnhub/FMP `GET` JSON responses are cached in process for `MARKET_CACHE_TTL_MS` (default `30000`, bounded by `CACHE_MAX_ENTRIES` default `200`) and carry `X-Cache: HIT` or `X-Cache: MISS`. Errors and the sentiment `POST` are never added to the market cache. Sentiment has its own separate cache, 60 seconds per symbol. There is no `SENTIMENT_API_URL`: sentiment is computed in the backend from live Finnhub company news, reusing upstream connections through `pooledFetch` in `backend/http.js`.

| Method and path | Behavior |
| --- | --- |
| `GET /api/market/finnhub/search?q=` | Validates `q` (1-64 characters), calls `https://finnhub.io/api/v1/search` with `X-Finnhub-Token`, returns upstream JSON |
| `GET /api/market/finnhub/profile?symbol=` | Validates `symbol` (`^[A-Z][A-Z0-9.-]{0,9}$`), calls `/stock/profile2`, returns upstream JSON |
| `GET /api/market/finnhub/quote?symbol=` | Validates `symbol`, calls `/quote`, returns upstream JSON |
| `GET /api/market/fmp/search?query=` | Validates `query` (1-64 characters), calls stable FMP `/search-symbol` with `apikey` query param, falls back to `/search-name` and returns the first USD match |
| `POST /api/market/sentiment` | Validates body `{symbol}`, fetches live Finnhub `/company-news` for the last 14 days, scores headlines and summaries with the server-side sentiment analyzer, and returns `{symbol, score}` (0 to 1) |

Validation failures return `400 {"error":"Invalid symbol"}` or `400 {"error":"Invalid query"}`. A missing provider key returns `503 {"error":"<Provider> is not configured"}`. Upstream `429` maps to `429 {"error":"Upstream rate limit"}`; other non-ok statuses, network errors, timeouts and malformed responses map to `502 {"error":"<Provider> request failed"}`. Requests use `AbortSignal.timeout(UPSTREAM_TIMEOUT_MS || 8000)`. An FMP HTTP 200 body containing `Error Message` or `Error` maps to `502 {"error":"FMP request failed"}` and is not cached. Provider keys and upstream URLs are never logged or returned in response bodies.

## CORS

Allowed headers are `Content-Type` and `Authorization`; exposed headers are `X-Request-Id` and `X-Cache`. `CORS_ORIGINS` must list exact origins. In production an empty list fails startup; in development an empty list keeps the permissive local default.

## Encrypted-key migration runbook

`backend/migration.js` exports `migrateKeys({ UserDetails, ModelDetails, key, keyId, apply, logger })`. The CLI is `backend/scripts/migrate-keys.js` (`yarn migrate:keys` from `backend/`); it loads the repo-root `.env`, defaults to dry-run and requires `--apply` to write. Missing or invalid `API_KEY_ENCRYPTION_KEY` exits non-zero without printing environment values, and only counts are logged.

What it does:

1. Scans user entries, backfills `apiKeyFingerprint` with HMAC-SHA256, encrypts plaintext `apiKey`/`apiSecretKey` using `user:<user_id>:<field>` AAD, verifies every roundtrip and is idempotent on already-encrypted/fingerprinted entries.
2. Scans model buyers, converts plaintext entries to `{email?, apiKeyFingerprint, purchasedAt}` (keeping existing email/purchasedAt), strips plaintext `apiKey`/`apiSecretKey`, and dedupes by fingerprint or email.
3. Never logs secret values.

Operator order:

1. Back up both MongoDB databases and record the backup location.
2. Update or disable the `ML/tensorforce_ml/trading/strategies.py` buyer-key consumer (tracked in issue #98). It reads buyer `apiKey`/`apiSecretKey` directly and will fail once secrets are stripped.
3. Run a dry-run: `cd backend && yarn migrate:keys` (or `node scripts/migrate-keys.js`). Review counts only.
4. Confirm `ALLOW_LEGACY_PLAINTEXT_KEYS` and deploy the backend with the same `API_KEY_ENCRYPTION_KEY`.
5. Apply: `cd backend && yarn migrate:keys --apply`. Re-run the same command to verify it reports zero changes.
6. Verify owner `GET /api/keys/:email` (with `Cache-Control: no-store`) and buyer routes, then rotate any keys that were ever exposed in plaintext or in browser bundles.
7. To rotate the encryption key later, add the old key to the deployment's secret store for decryption while writing with the new `API_KEY_ENCRYPTION_KEY_ID`, then re-run a dedicated re-encryption migration.

## Production rollout checklist

- [ ] **Do not deploy issue #46 to production until the frontend P0 Auth0-bearer issues #93, #94 and #95 ship.** The current WebD frontend sends no `Authorization` header, so production enforcement would break login, Profile, Shop and trading.
- [ ] Configure Auth0 API audience/scopes, the SPA `audience` + `scope`, and the Action adding verified `email`/`email_verified` claims.
- [ ] Set production env vars: `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `AUTH0_ISSUER`, `API_KEY_ENCRYPTION_KEY`, `API_KEY_ENCRYPTION_KEY_ID`, `CORS_ORIGINS` (exact origins), `ALPACA_PAPER=true`, and server-side data keys if `/news` or bars are used.
- [ ] Back up both databases, update/disable `ML/tensorforce_ml/trading/strategies.py` (issue #98), run `yarn migrate:keys` dry-run, then `yarn migrate:keys --apply`, and re-run to confirm a no-op.
- [ ] Confirm production startup fails closed when Auth0, encryption or CORS config is missing, and that anonymous protected routes return `401`.
- [ ] Verify `/api/alpaca/*` uses per-user keys and that `/api/alpaca/bars/:symbol` uses only server-side market-data keys.
- [ ] Set `FINNHUB_API_KEY`, `FMP_API_KEY` (and optional `UPSTREAM_TIMEOUT_MS`) for the market proxy and verify `/api/market/*` requires authentication.
- [ ] Note that caches and metrics are per-process: the TTL cache and Prometheus counters reset on pod restart and are not shared across replicas (bounded staleness by TTL). Scrape `/metrics` per pod and keep it internal.
