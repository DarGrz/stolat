import { execFile } from "child_process";
import { promisify } from "util";
import { mkdir } from "fs/promises";
import path from "path";
import sharp from "sharp";

const execFileAsync = promisify(execFile);

/**
 * Animated "Subskrybuj" button for 16:9 films made in the admin panel: pops up under the
 * karaoke line at 1 s, a cursor clicks it, it turns into "Dziękujemy!" with a heart and
 * slides away by 4 s. Rendered as transparent PNG frames of a bottom band, then overlaid.
 */

const FPS = 30;
const DURATION = 3.0;
export const SUBSCRIBE_START = 1.0;
const W = 1920;
const H = 1080;
const BAND_TOP = 780;
const BAND_H = H - BAND_TOP;

const PILL_W = 340;
const PILL_H = 62;
const PILL_X = (W - PILL_W) / 2;
// Bottom of the frame, below the karaoke line (its box ends about 990 px).
const PILL_Y = H - 12 - PILL_H - BAND_TOP;
const FONT = 30;
const RED = [224, 38, 43];
const WHITE = [255, 255, 255];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - (1 - k) ** 3;
const easeIn = (k) => k ** 3;
const easeInOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(",")})`;
const mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k));

/** Piecewise-linear keyframes [[at, value], ...] over k in 0..1. */
function keys(frames, k) {
  for (let i = 1; i < frames.length; i++) {
    if (k <= frames[i][0]) {
      const [a, va] = frames[i - 1];
      const [b, vb] = frames[i];
      return lerp(va, vb, (k - a) / (b - a || 1));
    }
  }
  return frames.at(-1)[1];
}

const BELL = "M-11 7 Q-11 -9 0 -12 Q11 -9 11 7 L14 10 L-14 10 Z M-3 12 A3 3 0 0 0 3 12 Z M-2 -13 A2 2 0 0 1 2 -13 Z";
const HEART = "M0 11 C-15 1 -15 -10 -7 -11 C-3 -11 0 -8 0 -5 C0 -8 3 -11 7 -11 C15 -10 15 1 0 11 Z";
const CURSOR = "M0 0 L0 26 L7 19 L11 30 L16 28 L12 17 L21 17 Z";

function frameSvg(t) {
  // Entry (0–0.8 s): slide up with a slight overshoot.
  const e = easeOut(clamp(t / 0.8));
  let dy = keys([[0, 40], [0.65, -4], [1, 0]], e);
  let scale = keys([[0, 0.7], [0.65, 1.04], [1, 1]], e);
  let opacity = keys([[0, 0], [0.5, 1], [1, 1]], e);

  // Click (1.35 s): short press.
  const press = clamp((t - 1.35) / 0.32);
  if (press > 0 && press < 1) scale *= 1 - 0.06 * Math.sin(Math.PI * press);

  // Exit (2.4–3.0 s): slide down and fade.
  const x = easeIn(clamp((t - 2.4) / 0.6));
  dy += 24 * x;
  scale *= lerp(1, 0.92, x);
  opacity *= 1 - x;

  // State change (1.45 s): red "Subskrybuj" → white "Dziękujemy!" with a heart.
  const k = easeOut(clamp((t - 1.45) / 0.4));
  const bg = mix(RED, WHITE, k);
  const fg = mix(WHITE, RED, k);
  const heartK = clamp((t - 1.45) / 0.65);
  const heartScale = heartK <= 0 ? 0 : keys([[0, 0], [0.55, 1.35], [0.8, 0.9], [1, 1]], heartK);

  const cx = W / 2;
  const cy = PILL_Y + PILL_H / 2;
  const iconX = PILL_X + 40;
  const textX = PILL_X + 40 + 26 + (PILL_W - 40 - 26 - 24) / 2;
  const textY = cy + FONT * 0.36;

  // Ripple from the click point, clipped to the button.
  const clickX = PILL_X + PILL_W * 0.62;
  const r = clamp((t - 1.35) / 0.65);
  const ripple = r > 0 && r < 1
    ? `<circle cx="${clickX}" cy="${cy}" r="${12 + 110 * easeOut(r)}" fill="#fff" opacity="${0.45 * (1 - r)}" clip-path="url(#pill)"/>`
    : "";

  const button = opacity <= 0.001 ? "" : `
    <g opacity="${opacity.toFixed(3)}" transform="translate(${cx} ${cy + dy}) scale(${scale.toFixed(4)}) translate(${-cx} ${-cy})">
      <rect x="${PILL_X}" y="${PILL_Y}" width="${PILL_W}" height="${PILL_H}" rx="${PILL_H / 2}" fill="${rgb(bg)}"/>
      ${ripple}
      <g transform="translate(${iconX} ${cy}) scale(${(1 - k).toFixed(3)})" opacity="${(1 - k).toFixed(3)}"><path d="${BELL}" fill="${rgb(fg)}"/></g>
      <g transform="translate(${iconX} ${cy}) scale(${heartScale.toFixed(3)})"><path d="${HEART}" fill="${rgb(RED)}"/></g>
      <text x="${textX}" y="${textY - 8 * k}" opacity="${(1 - k).toFixed(3)}" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="${FONT}" fill="${rgb(fg)}">Subskrybuj</text>
      <text x="${textX}" y="${textY + 8 * (1 - k)}" opacity="${k.toFixed(3)}" text-anchor="middle" font-family="DejaVu Sans" font-weight="bold" font-size="${FONT}" fill="${rgb(fg)}">Dziękujemy!</text>
    </g>`;

  // Cursor (0.5–1.35 s along an arc), gone right after the click.
  let cursor = "";
  const c = clamp((t - 0.5) / 0.85);
  const gone = clamp((t - 1.4) / 0.2);
  if (c > 0 && gone < 1) {
    const u = easeInOut(c);
    const [sx, sy] = [W * 0.82, BAND_H + 40];
    const [qx, qy] = [W * 0.78, PILL_Y - 90];
    const [tx, ty] = [clickX, cy + 6];
    const px = (1 - u) ** 2 * sx + 2 * (1 - u) * u * qx + u ** 2 * tx;
    const py = (1 - u) ** 2 * sy + 2 * (1 - u) * u * qy + u ** 2 * ty;
    const op = Math.min(1, c * 4) * (1 - gone);
    cursor = `<g opacity="${op.toFixed(3)}" transform="translate(${px} ${py}) scale(${(1.7 * (1 - 0.4 * gone)).toFixed(3)})"><path d="${CURSOR}" fill="#fff" stroke="#222" stroke-width="1.6" stroke-linejoin="round"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${BAND_H}" viewBox="0 0 ${W} ${BAND_H}">
    <defs><clipPath id="pill"><rect x="${PILL_X}" y="${PILL_Y}" width="${PILL_W}" height="${PILL_H}" rx="${PILL_H / 2}"/></clipPath></defs>
    ${button}${cursor}
  </svg>`;
}

/** Renders the animation frames (transparent PNGs of the bottom band). */
export async function renderSubscribeFrames(dir) {
  await mkdir(dir, { recursive: true });
  const count = Math.round(DURATION * FPS);
  for (let i = 0; i < count; i++) {
    const file = path.join(dir, `f${String(i).padStart(3, "0")}.png`);
    await sharp(Buffer.from(frameSvg(i / FPS))).png({ compressionLevel: 1 }).toFile(file);
  }
  return path.join(dir, "f%03d.png");
}

/** Overlays the button on a finished 16:9 film (re-encodes the video, copies the audio). */
export async function addSubscribeButton({ inputPath, outputPath, workDir }) {
  const pattern = await renderSubscribeFrames(path.join(workDir, "subscribe"));
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-i", inputPath,
    "-framerate", String(FPS), "-itsoffset", String(SUBSCRIBE_START), "-i", pattern,
    "-filter_complex", `[0:v][1:v]overlay=0:${BAND_TOP}:eof_action=pass:format=auto,format=yuv420p[v]`,
    "-map", "[v]", "-map", "0:a?",
    "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
    "-c:a", "copy", "-movflags", "+faststart",
    outputPath,
  ]);
  return outputPath;
}
