# TensorForce Deployment Guide

This guide covers the Docker images, local Compose stack, Kubernetes manifests, and the gated
GitHub Actions CD workflow with automatic rollback for issue #51.

## Repository Layout

```
.dockerignore
docker/
  backend.Dockerfile          # Node 22 backend image (port 5000)
  webd.Dockerfile             # Vite build + nginx 1.27 runtime (port 80)
  ml-news.Dockerfile          # Python 3.11 Flask sentiment image (port 5050, CPU torch)
  nginx.conf                  # SPA fallback + static caching, listens on 80
docker-compose.yml            # Local multi-service stack
deploy/
  README.md                   # This guide
  k8s/base/                   # Namespace, ConfigMaps, Deployments, Services, Ingress, HPAs
  k8s/base/secret.example.yaml# Placeholder-only Secret template (not applied by kustomize)
  k8s/overlays/prod/          # Production overlay pointing at GHCR images
.github/workflows/ci.yml      # Tests + compose validation + Docker build matrix
.github/workflows/cd.yml      # GHCR publish + gated Kubernetes deploy + rollback
ML/News/requirements-runtime.txt # Slim runtime dependency manifest for the ML image
```

## Images and Local Builds

| Service | Dockerfile | Base images | Port | Non-root |
| --- | --- | --- | --- | --- |
| backend | `docker/backend.Dockerfile` | `node:22-bookworm-slim` | 5000 | uid 10001 |
| webd | `docker/webd.Dockerfile` | `node:22-bookworm-slim` build, `nginx:1.27-alpine` runtime | 80 | nginx workers |
| ml-news | `docker/ml-news.Dockerfile` | `python:3.11-slim` | 5050 | uid 10001 |

All images carry `org.opencontainers.image.source=https://github.com/manascb1344/TensorForce` so
GHCR packages link back to the repository.

Build images from the repository root:

```bash
docker build -f docker/backend.Dockerfile -t tensorforce-backend:local .
docker build -f docker/webd.Dockerfile \
  --build-arg VITE_API_BASE_URL=http://localhost:5000 \
  -t tensorforce-webd:local .
docker build -f docker/ml-news.Dockerfile -t tensorforce-ml-news:local .
```

WebD `VITE_*` values are build-time arguments compiled into the browser bundle. Pass only public
client credentials; never bake server secrets into the frontend. The Dockerfile defaults all
`VITE_*` arguments to empty strings when omitted.

The ML image uses CPU-only `torch==2.2.0` and pre-downloads
`distilbert-base-uncased-finetuned-sst-2-english` into `HF_HOME=/app/.cache/huggingface`, then
sets `HF_HUB_OFFLINE=1` and `TRANSFORMERS_OFFLINE=1` for runtime. The image is roughly 1.9 GB and
the first build can take several minutes. It installs the slim `ML/News/requirements-runtime.txt`
manifest rather than the legacy 172-line `ML/News/requirements.txt` (which contains an
unresolvable `timedelta==2020.12.3` pin and CUDA/desktop dependencies); fixing that legacy file
is a separate follow-up.

## Local Docker Compose Stack

`docker-compose.yml` defines `backend`, `webd`, and `ml-news` with `${VAR:-default}` interpolation,
so it parses and starts without a `.env` file. The compose stack defaults `NODE_ENV` to
`development` for a local smoke test; for a production-like local run set `NODE_ENV=production`
plus the required Auth0/encryption/CORS variables documented in `docs/AUTH.md`:

```bash
docker compose config -q
docker compose up -d --build
docker compose ps
curl http://localhost:5000/health
curl http://localhost:8080/
curl http://localhost:5050/health
curl -X POST http://localhost:5050/get_sentiment \
  -H 'Content-Type: application/json' -d '{"symbol":"SPY"}'
docker compose down
```

Services and ports:

- `backend`: host `5000` -> container `5000`, healthcheck on `GET /health`.
- `webd`: host `8080` -> container `80`, depends on the backend being healthy.
- `ml-news`: host `5050` -> container `5050`, `SENTIMENT_HOST=0.0.0.0`, healthcheck on `GET /health`.

Optional environment variables: `NODE_ENV`, `MONGODB_URI`, `MONGODB_MODELS_URI`,
`ALPACA_API_KEY`, `ALPACA_API_SECRET`, `APCA_API_KEY_ID`, `APCA_API_SECRET_KEY`, `FINNHUB_API_KEY`,
`FMP_API_KEY`, `UPSTREAM_TIMEOUT_MS`, `MARKET_CACHE_TTL_MS`, `CORS_ORIGINS`,
`AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `AUTH0_ISSUER`, `AUTH0_JWKS_URI`, `AUTH0_CLAIM_NAMESPACE`, `AUTH_REQUIRED`,
`API_KEY_ENCRYPTION_KEY`, `API_KEY_ENCRYPTION_KEY_ID`, `SENTIMENT_CORS_ORIGIN`, `SENTIMENT_SYMBOL`,
and the `VITE_*` build arguments. Leave them empty for a UI-only smoke test in development mode;
without MongoDB credentials the backend still serves `/health`. With `NODE_ENV=production`, the
backend intentionally fails closed unless `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, a valid 32-byte
`API_KEY_ENCRYPTION_KEY`, and a non-empty `CORS_ORIGINS` are provided (see `docs/AUTH.md`).

`MARKET_CACHE_TTL_MS` (default `30000`) bounds the in-process cache for successful Finnhub/FMP market proxy `GET` responses in the backend. Errors and the sentiment `POST` are not cached in that market cache. Sentiment itself has a separate 60 second per symbol cache. `AUTH0_CLAIM_NAMESPACE` is optional. Leave it empty to use standard `email` and `email_verified` claims, or set a prefix such as `https://app.example.com` when the Auth0 Action writes namespaced claims. The backend falls back to the standard claims when a namespaced claim is absent. It is not a secret, but it stays out of the base ConfigMap; set it per environment if needed.

Current backend contracts worth knowing when configuring clients: every non-2xx JSON error uses `{ error: "<message>" }`; `GET /api/keys/:email` returns only `{ success: true, hasApiKey, hasApiSecretKey }`; `GET /api/models/buyers/:model_id` returns a safe ownership array (`[{ owned: true }]` or `[]`) with no key material; `POST /api/dashboard` aggregates account, clock, portfolio history, activities and sentiment in one request; the WebD client talks to the backend market and Alpaca proxies with a Bearer token and never holds private provider keys (EmailJS public IDs are the one documented browser exception, see `docs/AUTH.md`).

After `docker compose up -d --no-build` (requires locally built images tagged `tensorforce-*:local`,
or use `docker compose up -d --build`), the same curl checks should return HTTP 200.

## GHCR Images and Tags

The CD workflow publishes three images to GitHub Container Registry under the lowercased repository
owner:

- `ghcr.io/<owner>/tensorforce-backend:<IMAGE_TAG>` and `:latest`
- `ghcr.io/<owner>/tensorforce-webd:<IMAGE_TAG>` and `:latest`
- `ghcr.io/<owner>/tensorforce-ml-news:<IMAGE_TAG>` and `:latest`

`<IMAGE_TAG>` is the CI `workflow_run.head_sha` for automatic runs, or `github.sha` for manual
`workflow_dispatch` runs. The production overlay defaults to `ghcr.io/manascb1344/tensorforce-*:latest`;
the deploy job rewrites the tags to the exact commit SHA before applying.

## Required GitHub Configuration

Repository variable:

- `DEPLOY_ENABLED`: set to `true` to allow the deploy job to run. Any other value (or unset)
  publishes images only and skips deployment.

Repository secret:

- `KUBE_CONFIG`: base64-encoded kubeconfig for the target cluster:

  ```bash
  base64 -w0 ~/.kube/config
  ```

Optional WebD build configuration (the workflow passes them to the WebD image build; omitted values
become empty strings):

- Variables: `VITE_API_BASE_URL`, `VITE_AUTH0_DOMAIN`,
  `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`, `VITE_AUTH0_SCOPE`,
  `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`,
  `VITE_EMAILJS_PUBLIC_KEY`. `VITE_AUTH0_AUDIENCE` must match the backend
  `AUTH0_AUDIENCE`; `VITE_AUTH0_SCOPE` defaults to `openid profile email` in the
  WebD build when omitted. Private Finnhub/FMP keys are
  server-only settings on the backend, never WebD build arguments. There is no `SENTIMENT_API_URL` setting: the backend scores live Finnhub company news in process.

Protect the `production` GitHub environment with required reviewers if you want manual approval
before deployment. The workflow never prints secret values.

## Cluster Prerequisites

1. A Kubernetes cluster with `kubectl` access represented by `KUBE_CONFIG`.
2. `metrics-server` installed for the HPAs to scale on CPU utilization.
3. An ingress controller (for example ingress-nginx) if you plan to use `deploy/k8s/base/ingress.yaml`.
   TLS/cert-manager is optional; update the placeholder host `tensorforce.example.com` and
   `ingressClassName` for your cluster.
4. If GHCR packages are private, create an image pull secret and reference it from the Deployments:

   ```bash
   kubectl -n tensorforce create secret docker-registry ghcr-pull \
     --docker-server=ghcr.io \
     --docker-username=<github-user> \
     --docker-password=<github-token>
   ```

   Then add `imagePullSecrets: [{name: ghcr-pull}]` to the pod templates (or patch it in a
   cluster-specific overlay).

Create the namespace and runtime secrets out of band. `deploy/k8s/base/secret.example.yaml`
contains placeholders only and is intentionally not listed in `kustomization.yaml`:

```bash
kubectl apply -f deploy/k8s/base/namespace.yaml
kubectl -n tensorforce create secret generic backend-secrets \
  --from-literal=MONGODB_URI='...' \
  --from-literal=MONGODB_MODELS_URI='...' \
  --from-literal=ALPACA_API_KEY='...' \
  --from-literal=ALPACA_API_SECRET='...' \
  --from-literal=APCA_API_KEY_ID='...' \
  --from-literal=APCA_API_SECRET_KEY='...' \
  --from-literal=FINNHUB_API_KEY='...' \
  --from-literal=FMP_API_KEY='...' \
  --from-literal=AUTH0_DOMAIN='...' \
  --from-literal=AUTH0_AUDIENCE='...' \
  --from-literal=API_KEY_ENCRYPTION_KEY='...'
kubectl -n tensorforce create secret generic ml-news-secrets \
  --from-literal=ALPACA_API_KEY='...' \
  --from-literal=ALPACA_API_SECRET='...'
```

The auth-related keys in `backend-secrets` are consumed by the backend after issue #46. Production
startup fails closed unless `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `API_KEY_ENCRYPTION_KEY` (32-byte
base64), and a non-empty `CORS_ORIGINS` are present. Do not set `DEPLOY_ENABLED=true` or deploy the
production overlay until the Auth0 tenant setup, frontend token/ownership/proxy plumbing
(#93/#94/#95), the encrypted-key migration (`docs/AUTH.md`), and the SentimentBot update (#98) are
complete.

## Kubernetes Manifest Layout

`deploy/k8s/base/` contains:

- `namespace.yaml`: namespace `tensorforce`.
- `backend-configmap.yaml`: `NODE_ENV=production`, `PORT=5000`, placeholder `CORS_ORIGINS`,
  `UPSTREAM_TIMEOUT_MS=8000`, `MARKET_CACHE_TTL_MS=30000`. The optional `AUTH0_CLAIM_NAMESPACE` is not set in the base ConfigMap; set it per environment only when the Auth0 Action writes namespaced claims.
- `ml-news-configmap.yaml`: `SENTIMENT_PORT=5050`, `SENTIMENT_HOST=0.0.0.0`, `SENTIMENT_SYMBOL=SPY`,
  placeholder `SENTIMENT_CORS_ORIGIN`.
- `secret.example.yaml`: placeholder-only Secret template (not applied).
- `backend-deployment.yaml` / `backend-service.yaml`: 2 replicas, port 5000, `/health` readiness and
  liveness probes, rolling update `maxUnavailable: 0`, `revisionHistoryLimit: 5`, requests
  100m/128Mi and limits 500m/256Mi, non-root uid 10001, and Prometheus scrape annotations for
  `/metrics` on port 5000.
- `webd-deployment.yaml` / `webd-service.yaml`: 2 replicas, port 80, `/` readiness and liveness
  probes, requests 50m/64Mi and limits 200m/128Mi.
- `ml-news-deployment.yaml` / `ml-news-service.yaml`: 1 replica, port 5050, startup/readiness/
  liveness probes on `/health`, requests 250m/1Gi and limits 1 CPU/2Gi, non-root uid 10001.
- `ingress.yaml`: placeholder host `tensorforce.example.com`, routes `/api`, `/news`, `/health`,
  and `/ready` to backend and `/` to webd. `/metrics` is deliberately not exposed by the Ingress.
- `hpa.yaml`: `autoscaling/v2` HPAs on 70% CPU utilization, backend 2-6 replicas and webd 2-6
  replicas. The memory-heavy `ml-news` Deployment intentionally has no HPA.
- `kustomization.yaml`: assembles all resources except `secret.example.yaml`.

`deploy/k8s/overlays/prod/kustomization.yaml` references `../../base` and maps the three base image
names to `ghcr.io/manascb1344/tensorforce-{backend,webd,ml-news}:latest`.

Backend readiness currently probes `/health` because `/ready` is introduced by issue #45; switch
the readiness probe to `/ready` after #45 is merged and deployed. `/health` reports process
liveness and database connection booleans, so it does not fail when MongoDB is unreachable.

## CD Behavior

`.github/workflows/cd.yml` has two jobs:

1. `publish` runs on a successful `CI` `workflow_run` for a push to `main`, or on manual
   `workflow_dispatch`. It logs in to GHCR with `GITHUB_TOKEN`, builds the three images with the
   GHA cache, and pushes `<IMAGE_TAG>` and `latest` tags.
2. `deploy` runs only when `vars.DEPLOY_ENABLED == 'true'` and the same trigger condition holds,
   under the `production` environment. It installs pinned `kubectl v1.32.0` and `kustomize
   v5.5.0`, decodes `secrets.KUBE_CONFIG`, runs `kustomize edit set image` in the prod overlay,
   sets `RELEASED=1`, applies `kubectl apply -k deploy/k8s/overlays/prod`, waits for rollout
   status on `backend`, `webd`, and `ml-news` with a 180s timeout, then port-forwards the Services
   for smoke tests:
   - backend `GET /health` must contain `"status":"ok"`,
   - webd `GET /` and `GET /dashboardv2` must return HTTP 200 (SPA fallback),
   - ml-news `POST /get_sentiment` must return HTTP 200 with a numeric body.

If any deploy step fails after the apply, the error trap kills the port-forwards and runs
`kubectl -n tensorforce rollout undo deployment/<name>` for `backend`, `webd`, and `ml-news`,
followed by `rollout status --timeout=120s`, then exits non-zero. Rollback is skipped cleanly on
the first deploy when a Deployment did not exist before the apply (there is no prior revision to
return to), and when no kubeconfig is available. If `secrets.KUBE_CONFIG` is missing or decodes
to an empty file, the workflow fails before touching the cluster. If `DEPLOY_ENABLED` is unset,
images are still published but deployment is skipped.

## Manual Rollback

`revisionHistoryLimit: 5` keeps recent revisions available:

```bash
kubectl -n tensorforce rollout history deployment/backend
kubectl -n tensorforce rollout undo deployment/backend
kubectl -n tensorforce rollout undo deployment/backend --to-revision=2
kubectl -n tensorforce rollout status deployment/backend --timeout=180s
```

Repeat for `webd` and `ml-news`. Verify with port-forwards:

```bash
kubectl -n tensorforce port-forward svc/backend 15000:5000 &
kubectl -n tensorforce port-forward svc/webd 18080:80 &
kubectl -n tensorforce port-forward svc/ml-news 15050:5050 &
curl -fsS http://127.0.0.1:15000/health
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:18080/dashboardv2
curl -fsS -X POST http://127.0.0.1:15050/get_sentiment \
  -H 'Content-Type: application/json' -d '{"symbol":"SPY"}'
```

## Scaling, Metrics and Cache Notes

- The backend and webd HPAs scale 2-6 replicas at 70% CPU and require `metrics-server`.
- The AI sentiment service (`ml-news`) has a memory-heavy model and stays at 1 replica; if you
  need HA, raise replicas and memory limits deliberately.
- The backend exposes Prometheus metrics at `/metrics` per pod. Scrape the pods directly (the pod
  template carries `prometheus.io/scrape`, `prometheus.io/port`, and `prometheus.io/path`
  annotations) or create a ServiceMonitor/pod scrape config; `/metrics` is not routed through the
  public Ingress.
- Metrics and any backend response caches are per-process. They reset on pod restart, and across
  replicas cache staleness is bounded by the cache TTL (30s for the model list, 60s for news).
  Scrape every pod rather than a single aggregated value.

## Locally Validated vs Not Validated

Validated locally in this repository:

- `docker compose config -q` with no `.env`.
- Real `docker build` and `docker run` of backend (`GET /health` 200), webd (`GET /` and
  `GET /dashboardv2` 200 via SPA fallback), and ml-news (`GET /health` 200 and numeric
  `POST /get_sentiment` 200).
- `docker compose up -d --no-build` healthy smoke against host ports 5000/8080/5050, then
  `docker compose down`.
- `kubectl kustomize deploy/k8s/overlays/prod`, `kubeconform -strict`, `actionlint` on both
  workflows, PyYAML parsing, and `bash -n` on extracted workflow scripts.
- GitHub API checks for the pinned action tags used in the workflows.
- A rollback stub test proving `kubectl rollout undo` is called for all three Deployments when a
  prior revision exists after `RELEASED=1`, and skipped on a first deploy.

Not validated locally (requires a real cluster, GitHub remote/secrets, or live services):

- GHCR login/push with `GITHUB_TOKEN` and package permissions.
- `workflow_run` triggering on GitHub and `KUBE_CONFIG` secret validity.
- `kubectl apply -k` against a real cluster, probe behavior, rollout timing, real automatic
  rollback, HPA scaling under `metrics-server`, Ingress/TLS reachability, and image pulling
  (including `imagePullSecrets` for private packages).
- Real MongoDB, Alpaca, Hugging Face network, or Auth0 tenant calls; production secrets must be
  provisioned in-cluster before deployment.
