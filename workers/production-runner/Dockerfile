# Production runner: polls the production queue and runs every step (Railway).
# Build context: the repository root.
FROM node:22-bookworm-slim

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY tsconfig.json ./
COPY src ./src
COPY workers/production-runner ./workers/production-runner

ENV NODE_ENV=production
CMD ["npx", "tsx", "workers/production-runner/runner.ts"]
