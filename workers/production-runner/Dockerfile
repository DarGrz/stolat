# Production runner: polls the production queue and runs every step (Railway).
# Build context: the repository root.
FROM node:22-bookworm-slim

# FFmpeg and fonts for the film montage, which runs inside this worker.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY tsconfig.json ./
COPY src ./src
# Fonts of the "Dziś imieniny" cards (drawn by resvg).
COPY assets/fonts ./assets/fonts
COPY workers/production-runner ./workers/production-runner
COPY workers/video-renderer ./workers/video-renderer

ENV NODE_ENV=production
CMD ["npx", "tsx", "workers/production-runner/runner.ts"]
