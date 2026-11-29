import http from "http";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, writeFile, rm, readFile } from "fs/promises";
import os from "os";
import path from "path";

const execFileAsync = promisify(execFile);
const PORT = Number(process.env.PORT || 8080);
const WORKER_SECRET = process.env.VIDEO_WORKER_SECRET || "";

const ALLOWED_HOSTS = new Set([
  "tempfile.aiquickdraw.com",
  "cdn1.suno.ai",
  "cdn2.suno.ai",
]);

function isAllowedUrl(rawUrl) {
  const u = new URL(rawUrl);
  if (u.protocol !== "https:") return false;
  if (u.hostname.endsWith(".supabase.co")) return true;
  return ALLOWED_HOSTS.has(u.hostname);
}

async function downloadFile(url, destPath) {
  if (!isAllowedUrl(url)) {
    throw new Error(`Blocked URL host: ${url}`);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(destPath, buf);
  return destPath;
}

async function probeDuration(filePath) {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", filePath,
  ]);
  const d = Number.parseFloat(stdout.trim());
  return Number.isFinite(d) && d > 0 ? d : 5;
}

async function chainScenesAndMakeLoop(scenePaths, workDir) {
  let rawCombined = scenePaths[0];

  if (scenePaths.length > 1) {
    const durs = await Promise.all(scenePaths.map(probeDuration));
    const fade = 0.8;
    let offset = durs[0] - fade;
    const filters = scenePaths.map(
      (_, i) => `[${i}:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[v${i}]`
    );

    let prev = "v0";
    for (let i = 1; i < scenePaths.length; i++) {
      const outTag = i === scenePaths.length - 1 ? "vout" : `vx${i}`;
      filters.push(
        `[${prev}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset.toFixed(2)}[${outTag}]`
      );
      prev = outTag;
      if (i < scenePaths.length - 1) offset += durs[i] - fade;
    }

    rawCombined = path.join(workDir, "combined-raw.mp4");
    const inputs = scenePaths.flatMap((p) => ["-i", p]);
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error",
      ...inputs,
      "-filter_complex", filters.join(";"),
      "-map", "[vout]", "-an", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart",
      rawCombined,
    ]);
  }

  const totalDur = await probeDuration(rawCombined);
  const cross = Math.min(1.0, totalDur / 3);
  const splitAt = (totalDur - cross).toFixed(3);
  const loopPath = path.join(workDir, "loop.mp4");

  await execFileAsync("ffmpeg", [
    "-y", "-v", "error", "-i", rawCombined,
    "-filter_complex",
    `[0:v]trim=start=${splitAt},setpts=PTS-STARTPTS[b];[0:v]trim=end=${splitAt},setpts=PTS-STARTPTS[a];[b][a]xfade=transition=fade:duration=${cross.toFixed(2)}:offset=0,format=yuv420p[v]`,
    "-map", "[v]", "-an", "-c:v", "libx264", "-crf", "18", "-movflags", "+faststart",
    loopPath,
  ]);

  return loopPath;
}

async function uploadToSupabaseStorage({ supabaseUrl, serviceRoleKey, bucket, objectPath, filePath, contentType }) {
  const bytes = await readFile(filePath);
  const res = await fetch(
    `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath}`,
    {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": contentType,
        "x-upsert": "true",
      },
      body: bytes,
    }
  );
  if (!res.ok) {
    throw new Error(`Storage upload failed (${res.status}): ${await res.text()}`);
  }
  return `${bucket}/${objectPath}`;
}

async function handleRender(body) {
  const {
    orderId,
    sceneUrls = [],
    audioUrl,
    card16x9Url,
    card9x16Url,
    allowShorts = false,
    supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY,
  } = body;

  if (!orderId || !Array.isArray(sceneUrls) || sceneUrls.length === 0 || !audioUrl) {
    throw new Error("Missing required fields: orderId, sceneUrls[], audioUrl");
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), `slc-${orderId}-`));
  try {
    const audioPath = await downloadFile(audioUrl, path.join(workDir, "audio.mp3"));
    const scenePaths = await Promise.all(
      sceneUrls.slice(0, 3).map((u, idx) => downloadFile(u, path.join(workDir, `s${idx + 1}.mp4`)))
    );
    const card16x9Path = card16x9Url
      ? await downloadFile(card16x9Url, path.join(workDir, "card-16x9.png"))
      : null;
    const card9x16Path = card9x16Url
      ? await downloadFile(card9x16Url, path.join(workDir, "card-9x16.png"))
      : null;

    const loopPath = await chainScenesAndMakeLoop(scenePaths, workDir);
    const full16x9Path = path.join(workDir, `${orderId}-16x9.mp4`);
    const audioDur = await probeDuration(audioPath);

    if (card16x9Path) {
      const introDur = 3.5;
      const outroDur = 3.5;
      const fadeDur = 0.8;
      const midDur = Math.max(4, audioDur - introDur - outroDur + fadeDur * 2);
      const off1 = (introDur - fadeDur).toFixed(2);
      const off2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        "-loop", "1", "-t", String(introDur), "-i", card16x9Path,
        "-stream_loop", "-1", "-i", loopPath,
        "-loop", "1", "-t", String(outroDur), "-i", card16x9Path,
        "-i", audioPath,
        "-filter_complex",
        [
          `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.6[intro]`,
          `[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
          `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=2.8:d=0.7[outro]`,
          `[intro][mid]xfade=transition=fade:duration=${fadeDur}:offset=${off1}[v1]`,
          `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${off2}[vout]`,
        ].join(";"),
        "-map", "[vout]", "-map", "3:a:0",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        full16x9Path,
      ]);
    } else {
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        "-stream_loop", "-1", "-i", loopPath,
        "-i", audioPath,
        "-map", "0:v:0", "-map", "1:a:0",
        "-vf", "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        full16x9Path,
      ]);
    }

    let reelsPath = null;
    if (allowShorts && card9x16Path) {
      const reelsLoop3s = path.join(workDir, "reels-3s.mp4");
      reelsPath = path.join(workDir, `${orderId}-reels-9x16.mp4`);
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error", "-loop", "1", "-t", "3", "-i", card9x16Path,
        "-vf", "scale=1200:-1,zoompan=z='1+0.035*sin(PI*on/90)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=90:s=1080x1920:fps=30,format=yuv420p",
        "-an", "-c:v", "libx264", "-crf", "18", reelsLoop3s,
      ]);
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error", "-stream_loop", "-1", "-i", reelsLoop3s,
        "-ss", "00:00:15", "-t", "30", "-i", audioPath,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        reelsPath,
      ]);
    }

    const { stdout: probeOut } = await execFileAsync("ffprobe", [
      "-v", "error",
      "-show_entries", "stream=codec_type,codec_name,width,height",
      "-show_entries", "format=duration",
      "-of", "json",
      full16x9Path,
    ]);
    const probeJson = JSON.parse(probeOut || "{}");
    const streams = Array.isArray(probeJson.streams) ? probeJson.streams : [];
    const videoStream = streams.find((s) => s.codec_type === "video");
    const audioStream = streams.find((s) => s.codec_type === "audio");
    if (!videoStream || !audioStream) {
      throw new Error("ffprobe verification failed: missing video or audio stream");
    }
    if (videoStream.width !== 1920 || videoStream.height !== 1080) {
      throw new Error(`ffprobe verification failed: unexpected dimensions ${videoStream.width}x${videoStream.height}`);
    }

    const uploaded = {};
    if (supabaseUrl && supabaseServiceRoleKey) {
      uploaded.full16x9StoragePath = await uploadToSupabaseStorage({
        supabaseUrl,
        serviceRoleKey: supabaseServiceRoleKey,
        bucket: "video",
        objectPath: `${orderId}/full-16x9.mp4`,
        filePath: full16x9Path,
        contentType: "video/mp4",
      });
      uploaded.mp3StoragePath = await uploadToSupabaseStorage({
        supabaseUrl,
        serviceRoleKey: supabaseServiceRoleKey,
        bucket: "audio",
        objectPath: `${orderId}/song.mp3`,
        filePath: audioPath,
        contentType: "audio/mpeg",
      });
      if (reelsPath) {
        uploaded.reels9x16StoragePath = await uploadToSupabaseStorage({
          supabaseUrl,
          serviceRoleKey: supabaseServiceRoleKey,
          bucket: "video",
          objectPath: `${orderId}/reels-9x16.mp4`,
          filePath: reelsPath,
          contentType: "video/mp4",
        });
      }
    }

    return { ok: true, orderId, durationSeconds: audioDur, uploaded };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, service: "stolatci-video-renderer" }));
    return;
  }

  if (req.method === "POST" && req.url === "/render") {
    if (WORKER_SECRET && req.headers.authorization !== `Bearer ${WORKER_SECRET}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }

    let raw = "";
    for await (const chunk of req) raw += chunk;

    try {
      const body = JSON.parse(raw || "{}");
      const result = await handleRender(body);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "Render failed" }));
    }
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`[stolatci-video-renderer] listening on :${PORT}`);
});
