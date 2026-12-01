import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";

const execFileAsync = promisify(execFile);

export async function makeEntranceSequence({ scenePath, imagePath, duration, width, height, workDir }) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", scenePath,
  ]);
  const sceneDuration = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(sceneDuration) || sceneDuration <= 1) {
    throw new Error("Animacja wejścia jest zbyt krótka lub ma nieprawidłowy czas trwania.");
  }
  // After the full clip, loop its settled second half forward and then backward (ping-pong):
  // a long cycle with no jump at the seam, instead of a short GIF-like repeat.
  const tailLength = Math.min(5, Math.max(2, sceneDuration / 2));
  const tailStart = Math.max(0, sceneDuration - tailLength);
  const tailPath = path.join(workDir, "entrance-tail.mp4");
  const outputPath = path.join(workDir, "entrance-sequence.mp4");
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error", "-ss", String(tailStart), "-i", scenePath,
    "-filter_complex", "[0:v]setpts=PTS-STARTPTS,split[f][r];[r]reverse,trim=start_frame=1,setpts=PTS-STARTPTS[b];[f][b]concat=n=2:v=1:a=0[v]",
    "-map", "[v]", "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "20", tailPath,
  ]);
  const normalize = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},fps=30,setsar=1,format=yuv420p,setpts=PTS-STARTPTS`;
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error",
    "-loop", "1", "-framerate", "30", "-t", "1", "-i", imagePath,
    "-i", scenePath,
    "-stream_loop", "-1", "-i", tailPath,
    "-filter_complex", `[0:v]${normalize}[intro];[1:v]${normalize}[entrance];[2:v]${normalize}[tail];[intro][entrance][tail]concat=n=3:v=1:a=0[v]`,
    "-map", "[v]", "-t", String(duration), "-an",
    "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-pix_fmt", "yuv420p", outputPath,
  ]);
  return outputPath;
}
