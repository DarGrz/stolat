# "Koncert życzeń" streamer: a 24/7 YouTube live stream of our published films.
# Build in this folder:  docker build -t koncert .
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY streamer.mjs overlays.mjs ./

ENV NODE_ENV=production
CMD ["node", "streamer.mjs"]
