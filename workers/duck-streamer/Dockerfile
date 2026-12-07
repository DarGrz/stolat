# "LIVE · Życie kaczki" streamer: the 24/7 vertical YouTube live of the duck.
# Build in this folder:  docker build -t kaczka .
# The clips are not in the image: mount their folder at /clips (see README.md).
FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg ca-certificates fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY streamer.mjs overlays.mjs youtube.mjs story.json logo.png wykluczone.txt ./

ENV NODE_ENV=production DUCK_CLIPS_DIR=/clips DUCK_STATE_FILE=/data/stan-kaczki.json
CMD ["node", "streamer.mjs"]
