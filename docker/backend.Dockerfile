# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS deps
WORKDIR /app/backend
RUN corepack enable && corepack prepare yarn@1.22.22 --activate
COPY backend/package.json backend/yarn.lock ./
RUN yarn install --frozen-lockfile --production=true

FROM node:22-bookworm-slim AS runtime
LABEL org.opencontainers.image.source=https://github.com/manascb1344/TensorForce
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=deps /app/backend/node_modules ./node_modules
COPY backend/ ./
RUN useradd --create-home --uid 10001 appuser && chown -R appuser:appuser /app
USER appuser
ENV PORT=5000
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "const p=process.env.PORT||5000;fetch('http://127.0.0.1:'+p+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "index.js"]
