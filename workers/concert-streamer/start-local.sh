#!/bin/bash
# Runs the streamer on this computer with YOUTUBE_STREAM_KEY and CONCERT_TOKEN from the
# project's .env.local (nothing is printed). Ctrl+C ends the broadcast.
set -euo pipefail
cd "$(dirname "$0")"
ENV_FILE=../../.env.local
read_var() { grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
export YOUTUBE_STREAM_KEY="$(read_var YOUTUBE_STREAM_KEY)"
export CONCERT_TOKEN="$(read_var CONCERT_TOKEN)"
export CONCERT_API="${CONCERT_API:-https://www.stolatci.pl}"
[ -d node_modules ] || npm install --no-audit --no-fund
exec node streamer.mjs
