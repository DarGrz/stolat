#!/bin/bash
# Runs the duck streamer on this computer: clips from scripts/live-kaczka/out-realne, progress in
# stan-kaczki.json, the concert's two stream keys (horizontal + vertical) and the YouTube OAuth from
# the project's .env.local
# (nothing is printed). Ctrl+C ends the broadcast.
#
#   ./start-local.sh        – YouTube, real subscriber count
#   ./start-local.sh test   – no YouTube: writes /tmp/kaczka.flv (horizontal) and /tmp/kaczka-pion.flv
#                             (vertical) for 3 min, simulated count
#                             0 → 380 → 520 → 800 → 1010 (two transitions), reactions every ~15 s
set -euo pipefail
cd "$(dirname "$0")"
# .env.local and the clips are not in git: in a git worktree they are in the main checkout.
MAIN="$(cd "$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || echo ../../.git)/.." && pwd)"
ENV_FILE=../../.env.local
[ -f "$ENV_FILE" ] || ENV_FILE="$MAIN/.env.local"
if [ -z "${DUCK_CLIPS_DIR:-}" ] && [ ! -d ../../scripts/live-kaczka/out-realne ]; then
  export DUCK_CLIPS_DIR="$MAIN/scripts/live-kaczka/out-realne"
fi
read_var() { [ -f "$ENV_FILE" ] && grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true; }
[ -d node_modules ] || npm install --no-audit --no-fund

if [ "${1:-}" = "test" ]; then
  export DUCK_OUTPUT="${DUCK_OUTPUT:-/tmp/kaczka.flv}"
  export DUCK_VERTICAL_OUTPUT="${DUCK_VERTICAL_OUTPUT:-/tmp/kaczka-pion.flv}"
  export DUCK_STATE_FILE="${DUCK_STATE_FILE:-/tmp/stan-kaczki-test.json}"
  rm -f "$DUCK_STATE_FILE"
  export DUCK_FAKE_SUBS="${DUCK_FAKE_SUBS:-0@0,380@20,520@40,800@70,1010@100}"
  export DUCK_REACTION_EVERY_MINUTES="${DUCK_REACTION_EVERY_MINUTES:-0.25}"
  export DUCK_FIRST_EVENT_MINUTES="${DUCK_FIRST_EVENT_MINUTES:-0.5}"
  export DUCK_EVENT_MINUTES="${DUCK_EVENT_MINUTES:-0.4}"
  export DUCK_MAX_SECONDS="${DUCK_MAX_SECONDS:-180}"
else
  # The same keys as the concert streamer (they broadcast in turns, never at once).
  # The project's YouTube OAuth reads the subscriber count: 1 unit a minute.
  for v in YOUTUBE_DUCK_STREAM_KEY YOUTUBE_DUCK_VERTICAL_STREAM_KEY YOUTUBE_CLIENT_ID YOUTUBE_CLIENT_SECRET YOUTUBE_REFRESH_TOKEN DUCK_YT_API_KEY DUCK_CHANNEL_ID; do
    value="$(read_var "$v")"
    [ -n "$value" ] && [ -z "${!v:-}" ] && export "$v=$value"
  done
  # Like the concert: the main key gets the horizontal picture, the vertical key the vertical one.
  [ -n "${YOUTUBE_DUCK_STREAM_KEY:-}" ] || export YOUTUBE_DUCK_STREAM_KEY="$(read_var YOUTUBE_STREAM_KEY)"
  if [ -z "${YOUTUBE_DUCK_VERTICAL_STREAM_KEY:-}" ]; then
    KEY="$(read_var YOUTUBE_VERTICAL_STREAM_KEY)"
    [ -n "$KEY" ] || KEY="$(read_var YOUTUBE_STREAM_KEY_PION)"
    export YOUTUBE_DUCK_VERTICAL_STREAM_KEY="$KEY"
  fi
  echo "poziom: $([ -n "$YOUTUBE_DUCK_STREAM_KEY" ] && echo 'główny klucz koncertu' || echo brak) · pion: $([ -n "$YOUTUBE_DUCK_VERTICAL_STREAM_KEY" ] && echo 'pionowy klucz koncertu' || echo brak)"
fi
exec node streamer.mjs
