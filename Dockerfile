# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && apk add --no-cache openssl libc6-compat

FROM base AS deps
WORKDIR /app
COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

FROM deps AS builder
WORKDIR /app
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Placeholder build-time secrets (never baked into client bundles; runtime overrides via env_file)
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/kapantransfer?schema=public"
ENV BETTER_AUTH_URL="http://localhost:3000"
ENV BETTER_AUTH_SECRET="build-time-placeholder-secret-32-chars-min"
ENV APP_ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
RUN pnpm prisma generate && pnpm build && pnpm worker:build

FROM base AS production
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 kapantransfer

COPY --from=builder --chown=kapantransfer:nodejs /app/public ./public
COPY --from=builder --chown=kapantransfer:nodejs /app/.next/standalone ./
COPY --from=builder --chown=kapantransfer:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=kapantransfer:nodejs /app/dist/worker ./dist/worker
COPY --from=builder --chown=kapantransfer:nodejs /app/prisma ./prisma

USER kapantransfer
EXPOSE 3000

CMD ["node", "server.js"]
