import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);

const FPS = 30;
/** Crossfade between pictures (seconds). */
const FADE = 0.6;
/** Camera travel over a scene: zoom factor reached at the end of the move. */
const ZOOM = 1.14;

/**
 * zoompan expressions per camera move. `on` is the output frame number and `N` the
 * number of frames of the segment; the picture is upscaled first so the move is smooth.
 */
function motionFilter(motion, frames, width, height) {
  const t = `(on/${Math.max(1, frames - 1)})`;
  const centerX = "iw/2-(iw/zoom/2)";
  const centerY = "ih/2-(ih/zoom/2)";
  const moves = {
    in: { z: `1+${(ZOOM - 1).toFixed(3)}*${t}`, x: centerX, y: centerY },
    out: { z: `${ZOOM}-${(ZOOM - 1).toFixed(3)}*${t}`, x: centerX, y: centerY },
    right: { z: `${ZOOM}`, x: `(iw-iw/zoom)*${t}`, y: centerY },
    left: { z: `${ZOOM}`, x: `(iw-iw/zoom)*(1-${t})`, y: centerY },
    up: { z: `${ZOOM}`, x: centerX, y: `(ih-ih/zoom)*(1-${t})` },
  };
  const m = moves[motion] ?? moves.in;
  return [
    `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase`,
    `crop=${width * 2}:${height * 2}`,
    `zoompan=z='${m.z}':x='${m.x}':y='${m.y}':d=${frames}:s=${width}x${height}:fps=${FPS}`,
    "setsar=1",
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
        "-y", "-v", "error", "-i", sceneImagePaths[seg.scene],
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
  const outPath = path.join(workDir, "story.mp4");
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    ...parts.flatMap((p) => ["-i", p]),
    "-filter_complex", filters.join(";"),
    "-map", "[vout]", "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p",
    "-t", duration.toFixed(3), outPath,
  ]);
  return outPath;
}
