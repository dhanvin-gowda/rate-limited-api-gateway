# syntax=docker/dockerfile:1

# ──────────────────────────────────────────────
# Base stage – pnpm workspace install
# ──────────────────────────────────────────────
FROM node:22-alpine AS base
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

# Copy only workspace manifests first (better layer caching)
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY services/gateway/package.json services/gateway/
COPY services/worker/package.json services/worker/
COPY services/health-worker/package.json services/health-worker/
COPY services/frontend/package.json services/frontend/

RUN pnpm install --frozen-lockfile

# Copy full source
COPY . .

# ──────────────────────────────────────────────
# Gateway – Express API server
# ──────────────────────────────────────────────
FROM base AS gateway
EXPOSE 8001
CMD ["pnpm", "--filter", "@gateway/gateway", "start"]

# ──────────────────────────────────────────────
# Worker – BullMQ queue consumer
# ──────────────────────────────────────────────
FROM base AS worker
CMD ["pnpm", "--filter", "@gateway/worker", "start"]

# ──────────────────────────────────────────────
# Health Worker – health-check runner
# ──────────────────────────────────────────────
FROM base AS health-worker
CMD ["pnpm", "--filter", "@gateway/health-worker", "start"]

# ──────────────────────────────────────────────
# Frontend build – Vite produces static assets
# ──────────────────────────────────────────────
FROM base AS frontend-build
ARG VITE_GATEWAY_URL=""
ENV VITE_GATEWAY_URL=$VITE_GATEWAY_URL
RUN cd services/frontend && pnpm build

# ──────────────────────────────────────────────
# Frontend – static files served with `serve`
# ──────────────────────────────────────────────
FROM node:22-alpine AS frontend
RUN npm install -g serve
WORKDIR /app
COPY --from=frontend-build /app/services/frontend/dist ./dist
EXPOSE 8080
ENTRYPOINT ["sh", "-c", "serve -s dist -l ${PORT:-8080}"]
