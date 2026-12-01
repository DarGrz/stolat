import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);

const FPS = 30;
/** Crossfade between pictures (seconds). */
const FADE = 0.6;
/** Extra seconds the last picture holds past the song (never seen: the final film is cut to the audio). */
const TAIL = 4;
/** Camera travel over a scene: zoom factor reached at the end of the move. */
const ZOOM = 1.14;

/**
 * Camera move over a still picture. The picture is first fitted to the frame, then the
 * `perspective` filter samples the moving window with subpixel precision (bilinear, ~40% faster than bicubic), so slow
 * pans and zooms glide smoothly. (zoompan rounds the window to whole pixels, which made
 * slow moves visibly jitter.) `on` is the output frame number.
 */
export function motionFilter(motion, frames, width, height) {
  const t = `(on/${Math.max(1, frames - 1)})`;
  const zoomIn = `(1+${(ZOOM - 1).toFixed(3)}*${t})`;
  const zoomOut = `(${ZOOM}-${(ZOOM - 1).toFixed(3)}*${t})`;
  const fixed = `${ZOOM}`;
  // Window of the picture shown at each frame: zoom factor and top-left corner (frame pixels).
  const moves = {
    in: { z: zoomIn, x: (z) => `(W-W/${z})/2`, y: (z) => `(H-H/${z})/2` },
    out: { z: zoomOut, x: (z) => `(W-W/${z})/2`, y: (z) => `(H-H/${z})/2` },
    right: { z: fixed, x: (z) => `(W-W/${z})*${t}`, y: (z) => `(H-H/${z})/2` },
    left: { z: fixed, x: (z) => `(W-W/${z})*(1-${t})`, y: (z) => `(H-H/${z})/2` },
    up: { z: fixed, x: (z) => `(W-W/${z})/2`, y: (z) => `(H-H/${z})*(1-${t})` },
  };
  const m = moves[motion] ?? moves.in;
  const x0 = m.x(m.z);
  const y0 = m.y(m.z);
  const x1 = `${x0}+W/${m.z}`;
  const y1 = `${y0}+H/${m.z}`;
  const corners = [`${x0}`, `${y0}`, x1, `${y0}`, `${x0}`, y1, x1, y1].map((e) => `'${e}'`);
  return [
    `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos`,
    `crop=${width}:${height}`,
    "setsar=1",
    `perspective=${corners.map((c, i) => `${["x0", "y0", "x1", "y1", "x2", "y2", "x3", "y3"][i]}=${c}`).join(":")}:interpolation=linear:sense=source:eval=frame`,
    "format=yuv420p",
  ].join(",");
}

/** Keeps only valid segments, sorted, starting at 0 and before the end of the video. */
export function normalizeTimeline(timeline, sceneCount, duration) {
  const segments = (Array.isArray(timeline) ? timeline : [])
    .filter((s) => s && Number.isFinite(s.start) && s.start >= 0 && s.start < duration - 1)
    .filter((s) => s.kind === "card" || (s.kind === "scene" && Number.isInteger(s.scene) && s.scene >= 0 && s.scene < sceneCount))
    .sort((a, b) => a.start - b.start);
  if (!segments.length || segments[0].start !== 0) segments.unshift({ start: 0, kind: "card" });
  return segments.map((s, i) => ({ ...s, end: i + 1 < segments.length ? segments[i + 1].start : duration }));
}

/**
 * Builds the picture track of the whole song: the animated card (`basePath`, already as long
 * as the song) during card segments and the still scenes with camera motion in between,
 * joined with crossfades that start exactly at each segment's time (so it stays in sync).
 */
export async function buildStoryVideo({ basePath, sceneImagePaths, timeline, duration, width, height, workDir }) {
  const segments = normalizeTimeline(timeline, sceneImagePaths.length, duration);
  if (segments.length === 1) return basePath;

  const normalize = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=${FPS},setsar=1,format=yuv420p`;
  const parts = [];
  for (const [i, seg] of segments.entries()) {
    const last = i === segments.length - 1;
    // Every part except the last runs FADE longer so it can dissolve into the next one.
    const length = Math.max(0.5, seg.end - seg.start + (last ? 0 : FADE));
    const out = path.join(workDir, `story-${i}.mp4`);
    if (seg.kind === "card") {
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error", "-ss", seg.start.toFixed(3), "-t", length.toFixed(3), "-i", basePath,
        "-vf", normalize, "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-r", String(FPS), out,
      ]);
    } else {
      const frames = Math.round(length * FPS);
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error", "-loop", "1", "-framerate", String(FPS), "-i", sceneImagePaths[seg.scene],
        "-vf", motionFilter(seg.motion, frames, width, height), "-frames:v", String(frames),
        "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-r", String(FPS), out,
      ]);
    }
    parts.push(out);
  }

  const filters = parts.map((_, i) => `[${i}:v]settb=AVTB,fps=${FPS},format=yuv420p[p${i}]`);
  let prev = "p0";
  for (let i = 1; i < parts.length; i++) {
    const tag = i === parts.length - 1 ? "vout" : `x${i}`;
    filters.push(`[${prev}][p${i}]xfade=transition=fade:duration=${FADE}:offset=${segments[i].start.toFixed(3)}[${tag}]`);
    prev = tag;
  }
  // The last picture (the finale) holds for a few extra seconds: the film is looped into the
  // final encode, and without this tail its first frame (the still card) flashed at the end.
  filters[filters.length - 1] = filters.at(-1).replace(/\[vout\]$/, `[vlast];[vlast]tpad=stop_mode=clone:stop_duration=${TAIL}[vout]`);
  const outPath = path.join(workDir, "story.mp4");
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    ...parts.flatMap((p) => ["-i", p]),
    "-filter_complex", filters.join(";"),
    "-map", "[vout]", "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p",
    "-t", (duration + TAIL).toFixed(3), outPath,
  ]);
  return outPath;
}
