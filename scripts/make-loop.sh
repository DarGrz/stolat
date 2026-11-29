#!/usr/bin/env bash
# Makes a clip loop seamlessly: output(t) = blend(clip[T-d+t] -> clip[t]) for t in [0,d], then clip[t].
# The last frame is clip[T-d], which is exactly where the first frame starts -> no visible jump on loop.
# Usage: scripts/make-loop.sh in.mp4 out.mp4 [crossfade_seconds=1.5]
set -euo pipefail
in="$1"; out="$2"; d="${3:-1.5}"
T=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$in")
S=$(awk -v t="$T" -v d="$d" 'BEGIN{printf "%.3f", t-d}')
ffmpeg -y -v error -i "$in" -filter_complex \
  "[0:v]trim=start=${S},setpts=PTS-STARTPTS[b];[0:v]trim=end=${S},setpts=PTS-STARTPTS[a];[b][a]xfade=transition=fade:duration=${d}:offset=0,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -crf 18 -movflags +faststart "$out"
echo "OK: $out (długość $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")s)"
