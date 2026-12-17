# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS build
WORKDIR /app/WebD
RUN corepack enable && corepack prepare yarn@1.22.22 --activate
COPY WebD/package.json WebD/yarn.lock ./
RUN yarn install --frozen-lockfile
COPY WebD/ ./
ARG VITE_API_BASE_URL
ARG VITE_SENTIMENT_API_URL
ARG VITE_AUTH0_DOMAIN
ARG VITE_AUTH0_CLIENT_ID
ARG VITE_ALPACA_API_KEY
ARG VITE_ALPACA_API_SECRET
ARG VITE_FINNHUB_API_KEY
ARG VITE_FMP_API_KEY
ARG VITE_EMAILJS_SERVICE_ID
ARG VITE_EMAILJS_TEMPLATE_ID
ARG VITE_EMAILJS_PUBLIC_KEY
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL} \
    VITE_SENTIMENT_API_URL=${VITE_SENTIMENT_API_URL} \
    VITE_AUTH0_DOMAIN=${VITE_AUTH0_DOMAIN} \
    VITE_AUTH0_CLIENT_ID=${VITE_AUTH0_CLIENT_ID} \
    VITE_ALPACA_API_KEY=${VITE_ALPACA_API_KEY} \
    VITE_ALPACA_API_SECRET=${VITE_ALPACA_API_SECRET} \
    VITE_FINNHUB_API_KEY=${VITE_FINNHUB_API_KEY} \
    VITE_FMP_API_KEY=${VITE_FMP_API_KEY} \
    VITE_EMAILJS_SERVICE_ID=${VITE_EMAILJS_SERVICE_ID} \
    VITE_EMAILJS_TEMPLATE_ID=${VITE_EMAILJS_TEMPLATE_ID} \
    VITE_EMAILJS_PUBLIC_KEY=${VITE_EMAILJS_PUBLIC_KEY}
RUN yarn build

FROM nginx:1.27-alpine AS runtime
LABEL org.opencontainers.image.source=https://github.com/manascb1344/TensorForce
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/WebD/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null 2>&1 || exit 1
