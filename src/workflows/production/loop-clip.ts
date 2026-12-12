/**
 * A looped card clip (the card as its first and last frame) slows down at both ends: the model
 * eases in and settles on the last frame early, so the film's loop seam held about 2 s with
 * hardly any motion. Here the slow head and tail play faster and the middle a little slower,
 * so the clip keeps its length and its first and last frames (the loop stays seamless).
 * Needs FFmpeg: runs only in the production runner.
 */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Motion is sampled this many times a second. */
export const MOTION_FPS = 8;
const HEAD_SPEED = 2;
const TAIL_SPEED = 3;
/** The middle never plays slower than this (to fill the time the ends gave up). */
const MIN_MIDDLE_SPEED = 0.75;

export interface LoopPlan { head: number; tail: number; middleSpeed: number }

/**
 * Where the clip moves too little at its start and end: motion (frame differences, one per
 * 1/MOTION_FPS s) below half of the clip's median, smoothed over 3 samples. A head up to 1.5 s
 * and a tail up to 2.5 s; shorter than 0.3 s is left as it is. Null when nothing to fix.
 */
export function planLoop(motion: number[], duration: number): LoopPlan | null {
  if (motion.length < MOTION_FPS * 3) return null;
  const smooth = motion.map((_, i) => {
    const w = motion.slice(Math.max(0, i - 1), i + 2);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
  const sorted = [...smooth].sort((a, b) => a - b);
  const threshold = sorted[Math.floor(sorted.length / 2)] * 0.5;
  const first = smooth.findIndex((v) => v >= threshold);
  const last = smooth.length - 1 - [...smooth].reverse().findIndex((v) => v >= threshold);
  let head = Math.min(1.5, Math.max(0, first) / MOTION_FPS);
  let tail = Math.min(2.5, Math.max(0, duration - (last + 1) / MOTION_FPS));
  if (head < 0.3) head = 0;
  if (tail < 0.3) tail = 0;
  if (!head && !tail) return null;
  const middle = duration - head - tail;
  if (middle < 2) return null;
  // The middle slows down to keep the clip's length, within MIN_MIDDLE_SPEED.
  const middleSpeed = Math.max(MIN_MIDDLE_SPEED, Math.min(1, middle / (duration - head / HEAD_SPEED - tail / TAIL_SPEED)));
  return { head, tail, middleSpeed };
}

async function motionOf(file: string): Promise<number[]> {
  const { stdout } = await execFileAsync("ffmpeg", [
    "-v", "error", "-i", file, "-vf",
    `fps=${MOTION_FPS},scale=320:-1,tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-`,
    "-f", "null", "-",
  ], { maxBuffer: 8 * 1024 * 1024 });
  return [...stdout.matchAll(/lavfi\.signalstats\.YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
}

async function durationOf(file: string): Promise<number> {
  const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  return Number(stdout.trim());
}

/** The clip with its slow ends sped up (or unchanged when they move enough). */
export async function evenOutLoop(video: Buffer): Promise<{ video: Buffer; plan: LoopPlan | null }> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "slc-loop-"));
  try {
    const input = path.join(dir, "in.mp4");
    const output = path.join(dir, "out.mp4");
    await writeFile(input, video);
    const [duration, motion] = await Promise.all([durationOf(input), motionOf(input)]);
    const plan = planLoop(motion, duration);
    if (!plan) return { video, plan };
    const { head, tail, middleSpeed } = plan;
    const end = duration - tail;
    const parts: string[] = [];
    const labels: string[] = [];
    if (head) { parts.push(`[0:v]trim=0:${head.toFixed(3)},setpts=(PTS-STARTPTS)/${HEAD_SPEED}[h]`); labels.push("[h]"); }
    parts.push(`[0:v]trim=${head.toFixed(3)}:${end.toFixed(3)},setpts=(PTS-STARTPTS)/${middleSpeed.toFixed(4)}[m]`); labels.push("[m]");
    if (tail) { parts.push(`[0:v]trim=${end.toFixed(3)},setpts=(PTS-STARTPTS)/${TAIL_SPEED}[t]`); labels.push("[t]"); }
    const filter = `${parts.join(";")};${labels.join("")}concat=n=${labels.length}:v=1:a=0,fps=24[v]`;
    await execFileAsync("ffmpeg", ["-y", "-v", "error", "-i", input, "-filter_complex", filter, "-map", "[v]",
      "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", output]);
    return { video: await readFile(output), plan };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
