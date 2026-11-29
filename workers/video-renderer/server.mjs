import http from "http";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, writeFile, rm, readFile } from "fs/promises";
import os from "os";
import path from "path";
import sharp from "sharp";

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function buildOverlayPng({
  width,
  height,
  recipientName,
  occasionLabel,
  ageLabel,
  outPath,
}) {
  const topLabel = escapeXml(
    [ageLabel, occasionLabel || "URODZINY"].filter(Boolean).join(" · ").toUpperCase()
  );
  const mainTitle = escapeXml(`Sto lat, ${recipientName}!`);

  const cx = Math.round(width / 2);
  const centerY = Math.round(height * (height > width ? 0.25 : 0.27));
  const titleFont = Math.round(Math.min(width, height) * (mainTitle.length > 20 ? 0.072 : 0.088));
  const topFont = Math.round(Math.min(width, height) * 0.024);

  const subY = centerY - Math.round(titleFont * 0.92);
  const titleY = centerY + Math.round(titleFont * 0.25);
  const ornamentY = titleY + Math.round(titleFont * 0.42);
  const lineHalf = Math.round(width * 0.15);
  const vigRx = Math.round(width * 0.36);
  const vigRy = Math.round(height * (height > width ? 0.14 : 0.21));

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="softVignette" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#06111e" stop-opacity="0.72"/>
        <stop offset="55%" stop-color="#081725" stop-opacity="0.4"/>
        <stop offset="100%" stop-color="#081725" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="goldMetallic" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff8e1"/>
        <stop offset="38%" stop-color="#ffe0a2"/>
        <stop offset="72%" stop-color="#d8b06a"/>
        <stop offset="100%" stop-color="#a86c20"/>
      </linearGradient>
      <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d8b06a" stop-opacity="0"/>
        <stop offset="50%" stop-color="#ffe0a2" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </linearGradient>
      <filter id="luxuryShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="4" stdDeviation="7" flood-color="#030912" flood-opacity="0.95"/>
      </filter>
    </defs>

    <ellipse cx="${cx}" cy="${centerY}" rx="${vigRx}" ry="${vigRy}" fill="url(#softVignette)"/>
    <line x1="${cx - lineHalf}" y1="${subY - Math.round(topFont * 0.35)}" x2="${cx + lineHalf}" y2="${subY - Math.round(topFont * 0.35)}" stroke="url(#goldLine)" stroke-width="1.2" opacity="0.45"/>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="DejaVu Serif, Georgia, serif" font-size="${topFont}" font-weight="600" letter-spacing="3.5" fill="#e8c98b" filter="url(#luxuryShadow)">${topLabel}</text>
    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="DejaVu Serif, Georgia, serif" font-size="${titleFont}" font-weight="700" fill="url(#goldMetallic)" stroke="#4a2b08" stroke-width="1.2" paint-order="stroke" filter="url(#luxuryShadow)">${mainTitle}</text>
    <line x1="${cx - lineHalf}" y1="${ornamentY}" x2="${cx - 12}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
    <polygon points="${cx},${ornamentY - 5} ${cx + 5},${ornamentY} ${cx},${ornamentY + 5} ${cx - 5},${ornamentY}" fill="#ffe0a2" filter="url(#luxuryShadow)"/>
    <line x1="${cx + 12}" y1="${ornamentY}" x2="${cx + lineHalf}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
  </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(outPath);
  return outPath;
}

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
    recipientName,
    occasionLabel,
    ageLabel,
    senderLabel,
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

    // 1. Clean base video loop (NO text baked in yet)
    const loopPath = await chainScenesAndMakeLoop(scenePaths, workDir);
    const full16x9Path = path.join(workDir, `${orderId}-16x9.mp4`);
    const audioDur = await probeDuration(audioPath);

    const overlay16x9 = recipientName
      ? await buildOverlayPng({
          width: 1920,
          height: 1080,
          recipientName,
          occasionLabel,
          ageLabel,
          senderLabel,
          outPath: path.join(workDir, "overlay-16x9.png"),
        })
      : null;

    if (card16x9Path) {
      const introDur = 3.5;
      const outroDur = 3.5;
      const fadeDur = 0.8;
      const midDur = Math.max(4, audioDur - introDur - outroDur + fadeDur * 2);
      const off1 = (introDur - fadeDur).toFixed(2);
      const off2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

      const inputs = [
        "-loop", "1", "-t", String(introDur), "-i", card16x9Path,
        "-stream_loop", "-1", "-i", loopPath,
        "-loop", "1", "-t", String(outroDur), "-i", card16x9Path,
        "-i", audioPath,
      ];
      if (overlay16x9) inputs.push("-i", overlay16x9);

      const filterChain = [
        `[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=in:st=0:d=0.6[intro]`,
        `[1:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,trim=duration=${midDur.toFixed(2)},setpts=PTS-STARTPTS[mid]`,
        `[2:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p,fade=t=out:st=2.8:d=0.7[outro]`,
        `[intro][mid]xfade=transition=fade:duration=${fadeDur}:offset=${off1}[v1]`,
        overlay16x9
          ? `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${off2}[vbase];[vbase][4:v]overlay=0:0[vout]`
          : `[v1][outro]xfade=transition=fade:duration=${fadeDur}:offset=${off2}[vout]`,
      ].join(";");

      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...inputs,
        "-filter_complex", filterChain,
        "-map", "[vout]", "-map", "3:a:0",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        full16x9Path,
      ]);
    } else {
      const inputs = ["-stream_loop", "-1", "-i", loopPath, "-i", audioPath];
      if (overlay16x9) inputs.push("-i", overlay16x9);

      const vf = overlay16x9
        ? "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[vbase];[vbase][2:v]overlay=0:0[vout]"
        : "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[vout]";

      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...inputs,
        "-filter_complex", vf,
        "-map", "[vout]", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        full16x9Path,
      ]);
    }

    // 2. Crop 9:16 and 1:1 directly from clean loopPath BEFORE adding aspect-fitted text overlay
    let reelsPath = null;
    let squarePath = null;
    if (allowShorts) {
      const clipDur = Math.min(30, audioDur);

      reelsPath = path.join(workDir, `${orderId}-reels-9x16.mp4`);
      const overlay9x16 = recipientName
        ? await buildOverlayPng({
            width: 1080,
            height: 1920,
            recipientName,
            occasionLabel,
            ageLabel,
            senderLabel,
            outPath: path.join(workDir, "overlay-9x16.png"),
          })
        : null;
      const rInputs = ["-stream_loop", "-1", "-i", loopPath, "-t", String(clipDur), "-i", audioPath];
      if (overlay9x16) rInputs.push("-i", overlay9x16);
      const rFilter = overlay9x16
        ? "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vb];[vb][2:v]overlay=0:0[vo]"
        : "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vo]";
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...rInputs,
        "-filter_complex", rFilter,
        "-map", "[vo]", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        reelsPath,
      ]);

      squarePath = path.join(workDir, `${orderId}-square-1x1.mp4`);
      const overlay1x1 = recipientName
        ? await buildOverlayPng({
            width: 1080,
            height: 1080,
            recipientName,
            occasionLabel,
            ageLabel,
            senderLabel,
            outPath: path.join(workDir, "overlay-1x1.png"),
          })
        : null;
      const sInputs = ["-stream_loop", "-1", "-i", loopPath, "-t", String(clipDur), "-i", audioPath];
      if (overlay1x1) sInputs.push("-i", overlay1x1);
      const sFilter = overlay1x1
        ? "[0:v]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,fps=30,format=yuv420p[vb];[vb][2:v]overlay=0:0[vo]"
        : "[0:v]scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,fps=30,format=yuv420p[vo]";
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...sInputs,
        "-filter_complex", sFilter,
        "-map", "[vo]", "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest",
        squarePath,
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
      if (squarePath) {
        uploaded.square1x1StoragePath = await uploadToSupabaseStorage({
          supabaseUrl,
          serviceRoleKey: supabaseServiceRoleKey,
          bucket: "video",
          objectPath: `${orderId}/square-1x1.mp4`,
          filePath: squarePath,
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
