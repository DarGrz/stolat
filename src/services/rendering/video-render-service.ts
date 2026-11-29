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
  /** Optional 16:9 celebratory wishes card shown at start & end of the full 16:9 video */
  cardImagePath?: string;
  /** Optional 9:16 celebratory wishes card used to render a 3-second looped Reels/Shorts video */
  card9x16Path?: string;
  allowShorts?: boolean;
}

export interface RenderOrderVideoResult {
  fullVideoPath: string;
  mp3Path: string;
  reels9x16Path?: string;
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
 * Renders the 16:9 Full HD MP4 (1920x1080, 30fps, H.264/AAC, faststart), MP3,
 * and (when allowShorts + card9x16Path are provided) a 9:16 Reels video built
 * by looping a gentle 3-second animation of the 9:16 card over a 30s audio highlight.
 */
export async function renderOrderVideos(
  input: RenderOrderVideoInput
): Promise<RenderOrderVideoResult> {
  const ffmpeg = getFfmpegBin();
  const fullVideoPath = path.join(input.outputDir, `${input.orderId}-16x9.mp4`);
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
      `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=2.8:d=0.7[outro]`,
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

  // Reels / Shorts (9:16): 3-second seamless zoom-pulse animation of the 9:16 card looped over 30s of audio
  if (input.allowShorts && input.card9x16Path) {
    const reelsLoop3sPath = path.join(input.outputDir, `${input.orderId}-reels-3s.mp4`);
    const reels9x16Path = path.join(input.outputDir, `${input.orderId}-reels-9x16.mp4`);

    await execFileAsync(ffmpeg, [
      "-y",
      "-loop",
      "1",
      "-t",
      "3",
      "-i",
      input.card9x16Path,
      "-vf",
      "scale=1200:-1,zoompan=z='1+0.035*sin(PI*on/90)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=1080x1920:fps=30,format=yuv420p",
      "-an",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      reelsLoop3sPath,
    ]);

    await execFileAsync(ffmpeg, [
      "-y",
      "-stream_loop",
      "-1",
      "-i",
      reelsLoop3sPath,
      "-ss",
      "00:00:15",
      "-t",
      "30",
      "-i",
      input.audioPath,
      "-map",
      "0:v:0",
      "-map",
      "1:a:0",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-movflags",
      "+faststart",
      "-shortest",
      reels9x16Path,
    ]);

    result.reels9x16Path = reels9x16Path;
  }

  return result;
}
