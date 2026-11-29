import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);

export interface RenderOrderVideoInput {
  orderId: string;
  loopClipPath: string;
  audioPath: string;
  outputDir: string;
  titleText: string;
  allowShorts: boolean;
  /** Optional 16:9 celebratory wishes card (cake, balloons, champagne, wishes text) shown at start & end */
  cardImagePath?: string;
}

export interface RenderOrderVideoResult {
  fullVideoPath: string;
  mp3Path: string;
  short1Path?: string;
  short2Path?: string;
}

function getFfmpegBin(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

async function getAudioDurationSeconds(audioPath: string): Promise<number> {
  const ffprobe = process.env.FFPROBE_PATH || "ffprobe";
  const { stdout } = await execFileAsync(ffprobe, [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "csv=p=0",
    audioPath,
  ]);
  const parsed = Number.parseFloat(stdout.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 180;
}

/**
 * Loops a single Omni clip seamlessly to match the audio track duration.
 * When cardImagePath is provided, wraps the video with a 3s intro and 3s outro
 * of the celebratory wishes card (cake, balloons, champagne, wishes text).
 */
export async function renderOrderVideos(
  input: RenderOrderVideoInput
): Promise<RenderOrderVideoResult> {
  const ffmpeg = getFfmpegBin();
  const fullVideoPath = path.join(input.outputDir, `${input.orderId}-full.mp4`);
  const mp3Path = path.join(input.outputDir, `${input.orderId}.mp3`);

  if (input.cardImagePath) {
    const totalDur = await getAudioDurationSeconds(input.audioPath);
    const introDur = 3.5;
    const outroDur = 3.5;
    const fadeDur = 0.8;
    const midDur = Math.max(4, totalDur - introDur - outroDur + fadeDur * 2);
    const offset1 = (introDur - fadeDur).toFixed(2);
    const offset2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

    const filterComplex = [
      `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.6[intro]`,
      `[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
      `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=${(outroDur - 0.7).toFixed(2)}:d=0.7[outro]`,
      `[intro][mid]xfade=transition=fade:duration=${fadeDur}:offset=${offset1}[v1]`,
      `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${offset2}[vout]`,
    ].join(";");

    await execFileAsync(ffmpeg, [
      "-y",
      "-loop",
      "1",
      "-t",
      String(introDur),
      "-i",
      input.cardImagePath,
      "-stream_loop",
      "-1",
      "-i",
      input.loopClipPath,
      "-loop",
      "1",
      "-t",
      String(outroDur),
      "-i",
      input.cardImagePath,
      "-i",
      input.audioPath,
      "-filter_complex",
      filterComplex,
      "-map",
      "[vout]",
      "-map",
      "3:a:0",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-shortest",
      fullVideoPath,
    ]);
  } else {
    // 1. Render full 16:9 MP4 by looping the single clip to audio length
    await execFileAsync(ffmpeg, [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      input.loopClipPath,
      "-i",
      input.audioPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-vf",
      "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-shortest",
      fullVideoPath,
    ]);
  }

  // 2. Export MP3 audio
  await execFileAsync(ffmpeg, [
    "-y",
    "-i",
    input.audioPath,
    "-vn",
    "-codec:a",
    "libmp3lame",
    "-b:a",
    "192k",
    mp3Path,
  ]);

  const result: RenderOrderVideoResult = { fullVideoPath, mp3Path };

  // 3. Optional 9:16 Shorts (30s and 45s from different offsets)
  if (input.allowShorts) {
    const short1Path = path.join(input.outputDir, `${input.orderId}-short-1.mp4`);
    const short2Path = path.join(input.outputDir, `${input.orderId}-short-2.mp4`);

    await execFileAsync(ffmpeg, [
      "-y",
      "-ss",
      "00:00:15",
      "-t",
      "30",
      "-i",
      fullVideoPath,
      "-vf",
      "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      short1Path,
    ]);

    await execFileAsync(ffmpeg, [
      "-y",
      "-ss",
      "00:00:50",
      "-t",
      "45",
      "-i",
      fullVideoPath,
      "-vf",
      "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      "-movflags",
      "+faststart",
      short2Path,
    ]);

    result.short1Path = short1Path;
    result.short2Path = short2Path;
  }

  return result;
}
