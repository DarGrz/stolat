/** Film montage: everything the renderer does, without the HTTP server. */
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, mkdir, writeFile, rm, readFile, rename } from "fs/promises";
import { readdirSync } from "fs";
import { fileURLToPath } from "url";
import os from "os";
import path from "path";
import sharp from "sharp";
import { buildKaraokeAss } from "./karaoke.mjs";
import { addSubscribeButton } from "./subscribe.mjs";
import { makeEntranceSequence } from "./entrance.mjs";
import { buildStoryVideo } from "./story.mjs";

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
  const boxW = Math.round(width * (height > width ? 0.84 : 0.68));
  const boxH = Math.round(height * (height > width ? 0.22 : 0.32));
  const boxX = Math.round((width - boxW) / 2);
  const boxY = Math.round(height * (height > width ? 0.36 : 0.14));

  const titleFont = Math.round(Math.min(width, height) * (mainTitle.length > 20 ? 0.084 : 0.1));
  const topFont = Math.round(Math.min(width, height) * 0.028);

  const subY = boxY + Math.round(boxH * 0.24);
  const titleY = boxY + Math.round(boxH * 0.64);
  const ornamentY = boxY + Math.round(boxH * 0.82);
  const lineHalf = Math.round(boxW * 0.28);

  const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="boxFill" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#091829" stop-opacity="0.82"/>
        <stop offset="50%" stop-color="#0f2238" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#091829" stop-opacity="0.82"/>
      </linearGradient>
      <linearGradient id="goldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#d8b06a"/>
        <stop offset="25%" stop-color="#fff4ce"/>
        <stop offset="50%" stop-color="#d8b06a"/>
        <stop offset="75%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#b57a29"/>
      </linearGradient>
      <linearGradient id="goldMetallic" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff8e1"/>
        <stop offset="42%" stop-color="#ffe0a2"/>
        <stop offset="100%" stop-color="#d8b06a"/>
      </linearGradient>
      <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#d8b06a" stop-opacity="0"/>
        <stop offset="50%" stop-color="#fff0c2" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="edgeFlare" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
        <stop offset="30%" stop-color="#ffe0a2" stop-opacity="0.65"/>
        <stop offset="100%" stop-color="#d8b06a" stop-opacity="0"/>
      </radialGradient>
      <filter id="luxuryShadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="3" stdDeviation="5" flood-color="#030912" flood-opacity="0.9"/>
      </filter>
    </defs>

    <rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="26" fill="url(#boxFill)" stroke="url(#goldBorder)" stroke-width="2.5"/>
    <ellipse cx="${cx}" cy="${boxY}" rx="${Math.round(boxW * 0.14)}" ry="5" fill="url(#edgeFlare)"/>
    <ellipse cx="${cx}" cy="${boxY + boxH}" rx="${Math.round(boxW * 0.14)}" ry="5" fill="url(#edgeFlare)"/>

    <line x1="${cx - Math.round(boxW * 0.24)}" y1="${subY - Math.round(topFont * 0.35)}" x2="${cx - Math.round(boxW * 0.13)}" y2="${subY - Math.round(topFont * 0.35)}" stroke="#d8b06a" stroke-opacity="0.65" stroke-width="1.2"/>
    <text x="${cx}" y="${subY}" text-anchor="middle" font-family="DejaVu Serif, Georgia, serif" font-size="${topFont}" font-weight="600" letter-spacing="5" fill="#ffe0a2" filter="url(#luxuryShadow)">${topLabel}</text>
    <line x1="${cx + Math.round(boxW * 0.13)}" y1="${subY - Math.round(topFont * 0.35)}" x2="${cx + Math.round(boxW * 0.24)}" y2="${subY - Math.round(topFont * 0.35)}" stroke="#d8b06a" stroke-opacity="0.65" stroke-width="1.2"/>

    <text x="${cx}" y="${titleY}" text-anchor="middle" font-family="DejaVu Serif, Georgia, serif" font-size="${titleFont}" font-weight="700" fill="url(#goldMetallic)" filter="url(#luxuryShadow)">${mainTitle}</text>

    <line x1="${cx - lineHalf}" y1="${ornamentY}" x2="${cx - 46}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
    <ellipse cx="${cx - 28}" cy="${ornamentY - 3}" rx="6" ry="7.5" fill="url(#goldMetallic)" filter="url(#luxuryShadow)"/>
    <path d="M ${cx - 28} ${ornamentY + 5} Q ${cx - 30} ${ornamentY + 11} ${cx - 26} ${ornamentY + 15}" fill="none" stroke="#ffe0a2" stroke-width="1"/>
    <g stroke="#ffe0a2" stroke-linecap="round" filter="url(#luxuryShadow)">
      <line x1="${cx}" y1="${ornamentY - 12}" x2="${cx}" y2="${ornamentY + 12}" stroke-width="1.5"/>
      <line x1="${cx - 12}" y1="${ornamentY}" x2="${cx + 12}" y2="${ornamentY}" stroke-width="1.5"/>
      <line x1="${cx - 8}" y1="${ornamentY - 8}" x2="${cx + 8}" y2="${ornamentY + 8}" stroke-width="1.2"/>
      <line x1="${cx + 8}" y1="${ornamentY - 8}" x2="${cx - 8}" y2="${ornamentY + 8}" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${ornamentY}" r="2.5" fill="#fff8e1" stroke="none"/>
      <circle cx="${cx - 14}" cy="${ornamentY - 9}" r="1.4" fill="#ffe0a2" stroke="none"/>
      <circle cx="${cx + 14}" cy="${ornamentY - 9}" r="1.4" fill="#ffe0a2" stroke="none"/>
      <circle cx="${cx - 13}" cy="${ornamentY + 9}" r="1.2" fill="#d8b06a" stroke="none"/>
      <circle cx="${cx + 13}" cy="${ornamentY + 9}" r="1.2" fill="#d8b06a" stroke="none"/>
    </g>
    <ellipse cx="${cx + 28}" cy="${ornamentY - 3}" rx="6" ry="7.5" fill="url(#goldMetallic)" filter="url(#luxuryShadow)"/>
    <path d="M ${cx + 28} ${ornamentY + 5} Q ${cx + 30} ${ornamentY + 11} ${cx + 26} ${ornamentY + 15}" fill="none" stroke="#ffe0a2" stroke-width="1"/>
    <line x1="${cx + 46}" y1="${ornamentY}" x2="${cx + lineHalf}" y2="${ornamentY}" stroke="url(#goldLine)" stroke-width="1.5"/>
  </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(outPath);
  return outPath;
}

const execFileAsync = promisify(execFile);

/** Our ad graphics for the end of admin Shorts, shown in turn (endcards/01.jpg, 02.jpg, …). */
const END_CARD_SECONDS = 5;
const END_CARDS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "endcards");
function endCardFile(index) {
  if (!Number.isInteger(index) || index < 0) return null;
  try {
    const files = readdirSync(END_CARDS_DIR).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
    return files.length ? path.join(END_CARDS_DIR, files[index % files.length]) : null;
  } catch {
    return null;
  }
}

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

  // The tail and the head come from two seeked inputs of the same file. One input split with
  // trim made ffmpeg hold every raw frame up to the split for the crossfade: ~23 GB for the
  // 137 s clip of a daily song, and the worker was killed. Same picture, about 1 GB.
  await execFileAsync("ffmpeg", [
    "-y", "-v", "error", "-ss", splitAt, "-i", rawCombined, "-t", splitAt, "-i", rawCombined,
    "-filter_complex",
    `[0:v]setpts=PTS-STARTPTS[b];[1:v]setpts=PTS-STARTPTS[a];[b][a]xfade=transition=fade:duration=${cross.toFixed(2)}:offset=0,format=yuv420p[v]`,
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

/**
 * Singing that follows the song: the card animation over the whole song with the lip-synced
 * chorus clips laid over every chorus (dissolving in and out at the chorus edges).
 * Returns null without clips; any failure falls back to the card animation.
 */
export async function withLipSync({ lipSync, basePath, duration, dir }) {
  const urls = Array.isArray(lipSync?.clipUrls) ? lipSync.clipUrls.filter((u) => typeof u === "string") : [];
  const overlays = Array.isArray(lipSync?.overlays)
    ? lipSync.overlays.filter((o) => Number.isInteger(o.clip) && o.clip >= 0 && o.clip < urls.length
      && [o.at, o.from, o.duration].every(Number.isFinite) && o.duration > 0.3 && o.at < duration)
    : [];
  if (!urls.length || !overlays.length) return null;
  try {
    const lipDir = path.join(dir, "lipsync");
    await mkdir(lipDir, { recursive: true });
    const clipPaths = await Promise.all(urls.map((u, i) => downloadFile(u, path.join(lipDir, `clip-${i}.mp4`))));
    const fade = 0.3;
    const filters = ["[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[b0]"];
    overlays.forEach((o, i) => {
      const d = Math.min(o.duration, duration - o.at);
      filters.push(
        `[${i + 1}:v]trim=start=${o.from.toFixed(3)}:duration=${d.toFixed(3)},setpts=PTS-STARTPTS,` +
        "scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuva420p," +
        // A chorus dissolves in and out of the card; a following clip cuts in (it continues
        // from the previous clip's last frame).
        (o.fadeIn === false ? "null" : `fade=t=in:st=0:d=${fade}:alpha=1`) +
        (o.fadeOut ? `,fade=t=out:st=${Math.max(0, d - fade).toFixed(3)}:d=${fade}:alpha=1` : "") +
        `,setpts=PTS+${o.at.toFixed(3)}/TB[c${i}]`,
        `[b${i}][c${i}]overlay=eof_action=pass:enable='between(t,${o.at.toFixed(3)},${(o.at + d).toFixed(3)})'[b${i + 1}]`,
      );
    });
    const outPath = path.join(lipDir, "card-singing.mp4");
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error",
      "-stream_loop", "-1", "-t", duration.toFixed(3), "-i", basePath,
      ...overlays.flatMap((o) => ["-i", clipPaths[o.clip]]),
      "-filter_complex", filters.join(";"),
      "-map", `[b${overlays.length}]`, "-an", "-t", duration.toFixed(3),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", outPath,
    ]);
    return outPath;
  } catch (err) {
    console.error("[render] singing clips failed, using the card animation:", err);
    return null;
  }
}

/**
 * Story scenes over the song (verses) with the animated card in the choruses. Returns null
 * when there is no story; any failure falls back to the plain card loop.
 */
async function withStory({ story, basePath, duration, width, height, dir, name }) {
  const urls = Array.isArray(story?.sceneUrls) ? story.sceneUrls.filter((u) => typeof u === "string") : [];
  if (!urls.length || !Array.isArray(story?.timeline)) return null;
  try {
    const storyDir = path.join(dir, name);
    await mkdir(storyDir, { recursive: true });
    const sceneImagePaths = await Promise.all(urls.map((u, i) => downloadFile(u, path.join(storyDir, `scene-${i}.png`))));
    // The card must cover the whole song so any card segment can be cut from it.
    const fullBase = path.join(storyDir, "card-full.mp4");
    await execFileAsync("ffmpeg", [
      "-y", "-v", "error", "-stream_loop", "-1", "-i", basePath, "-t", duration.toFixed(3),
      "-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "16", "-pix_fmt", "yuv420p", fullBase,
    ]);
    return await buildStoryVideo({ basePath: fullBase, sceneImagePaths, timeline: story.timeline, duration, width, height, workDir: storyDir });
  } catch (err) {
    console.error(`[render] ${name} story failed, using the card loop:`, err);
    return null;
  }
}

/**
 * Renders one order's films (16:9, Short 9:16) with FFmpeg and uploads them to Supabase
 * Storage. Used in-process by the production runner and, for older setups, behind the HTTP
 * server in server.mjs.
 */
export async function handleRender(body) {
  const {
    orderId,
    sceneUrls = [],
    audioUrl,
    card16x9Url,
    titleOverlayUrl,
    recipientName,
    occasionLabel,
    ageLabel,
    senderLabel,
    brandLabel,
    verticalSceneUrl,
    entranceImageUrl,
    verticalEntranceImageUrl,
    alignedWords,
    lipSync,
    story,
    verticalStory,
    shortSeconds = 30,
    subscribeButton = false,
    endCard,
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
    // Golden title on pure black, screen-blended over the whole video (black = transparent).
    const titlePath = titleOverlayUrl
      ? await downloadFile(titleOverlayUrl, path.join(workDir, "title.png"))
      : null;

    const full16x9Path = path.join(workDir, `${orderId}-16x9.mp4`);
    const audioDur = await probeDuration(audioPath);
    // 1. Clean base video (NO text baked in yet)
    const loopPath = entranceImageUrl
      ? await makeEntranceSequence({
          scenePath: scenePaths[0],
          imagePath: await downloadFile(entranceImageUrl, path.join(workDir, "entrance.png")),
          duration: audioDur, width: 1920, height: 1080, workDir,
        })
      : await chainScenesAndMakeLoop(scenePaths, workDir);
    // The choruses with singing that follows the song (films with singers).
    const singingPath = (await withLipSync({ lipSync, basePath: loopPath, duration: audioDur, dir: workDir })) ?? loopPath;
    const storyLoopPath = await withStory({ story, basePath: singingPath, duration: audioDur, width: 1920, height: 1080, dir: workDir, name: "story16x9" });
    const finalLoopPath = storyLoopPath ?? singingPath;
    const karaoke = Array.isArray(alignedWords) && alignedWords.length > 0;
    if (karaoke) {
      await writeFile(path.join(workDir, "song.ass"), buildKaraokeAss(alignedWords));
      if (verticalSceneUrl) await writeFile(path.join(workDir, "short.ass"), buildKaraokeAss(alignedWords, true));
    }
    const fullOutput = karaoke ? "[karaoke]" : "[vout]";
    const fullCaptions = karaoke ? ";[vout]ass=song.ass[karaoke]" : "";

    let overlay16x9 = recipientName && !titlePath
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

    // Discreet brand mark in the bottom-right corner (merged into the overlay layer).
    if (brandLabel && !titlePath) {
      const brandSvg = `<svg width="1920" height="1080" xmlns="http://www.w3.org/2000/svg">
        <text x="1872" y="1040" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="700"
          fill="#ffffff" fill-opacity="0.72" stroke="#000000" stroke-opacity="0.25" stroke-width="1">${escapeXml(brandLabel)}</text>
      </svg>`;
      const brandPath = path.join(workDir, "overlay-brand.png");
      if (overlay16x9) {
        await sharp(overlay16x9).composite([{ input: Buffer.from(brandSvg) }]).png().toFile(brandPath);
      } else {
        await sharp(Buffer.from(brandSvg)).png().toFile(brandPath);
      }
      overlay16x9 = brandPath;
    }

    if (titlePath) {
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        "-stream_loop", "-1", "-i", finalLoopPath,
        "-i", audioPath,
        "-loop", "1", "-i", titlePath,
        "-filter_complex",
        [
          "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=gbrp[v]",
          "[2:v]scale=1920:1080,format=gbrp,curves=all='0/0 0.06/0 1/1'[t]",
          "[v][t]blend=all_mode=screen,format=yuv420p[vout]",
        ].join(";") + fullCaptions,
        "-map", fullOutput, "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest", "-t", audioDur.toFixed(3),
        full16x9Path,
      ], { cwd: workDir });
    } else if (card16x9Path) {
      const introDur = 3.5;
      const outroDur = 3.5;
      const fadeDur = 0.8;
      const midDur = Math.max(4, audioDur - introDur - outroDur + fadeDur * 2);
      const off1 = (introDur - fadeDur).toFixed(2);
      const off2 = (introDur - fadeDur + midDur - fadeDur).toFixed(2);

      const inputs = [
        "-loop", "1", "-t", String(introDur), "-i", card16x9Path,
        "-stream_loop", "-1", "-i", finalLoopPath,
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
        "-filter_complex", filterChain + fullCaptions,
        "-map", fullOutput, "-map", "3:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest", "-t", audioDur.toFixed(3),
        full16x9Path,
      ], { cwd: workDir });
    } else {
      const inputs = ["-stream_loop", "-1", "-i", finalLoopPath, "-i", audioPath];
      if (overlay16x9) inputs.push("-i", overlay16x9);

      const vf = overlay16x9
        ? "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[vbase];[vbase][2:v]overlay=0:0[vout]"
        : "[0:v]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,fps=30,format=yuv420p[vout]";

      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...inputs,
        "-filter_complex", vf + fullCaptions,
        "-map", fullOutput, "-map", "1:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest", "-t", audioDur.toFixed(3),
        full16x9Path,
      ], { cwd: workDir });
    }

    // Admin films: animated "Subskrybuj" button under the karaoke line (1–4 s).
    if (subscribeButton === true) {
      const withButton = path.join(workDir, `${orderId}-16x9-subscribe.mp4`);
      await addSubscribeButton({ inputPath: full16x9Path, outputPath: withButton, workDir });
      await rename(withButton, full16x9Path);
    }

    // 2. YouTube Short / Reels from a dedicated 9:16 clip (its own vertical graphic + title):
    //    looped over the opening of the song (the sung chorus), with the brand mark.
    let reelsPath = null;
    let squarePath = null;
    if (verticalSceneUrl) {
      const vScene = await downloadFile(verticalSceneUrl, path.join(workDir, "vertical.mp4"));
      const vDir = path.join(workDir, "v");
      await mkdir(vDir, { recursive: true });
      const dur = Math.max(5, Math.min(Number(shortSeconds) || 30, 59, audioDur));
      const vLoop = verticalEntranceImageUrl
        ? await makeEntranceSequence({
            scenePath: vScene,
            imagePath: await downloadFile(verticalEntranceImageUrl, path.join(vDir, "entrance.png")),
            duration: dur, width: 1080, height: 1920, workDir: vDir,
          })
        : await chainScenesAndMakeLoop([vScene], vDir);
      const vStoryPath = await withStory({ story: verticalStory, basePath: vLoop, duration: dur, width: 1080, height: 1920, dir: vDir, name: "story9x16" });
      reelsPath = path.join(workDir, `${orderId}-short-9x16.mp4`);
      const vInputs = ["-stream_loop", "-1", "-i", vStoryPath ?? vLoop, "-t", String(dur), "-i", audioPath];
      let vFilter = "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vo]";
      if (brandLabel) {
        // Inside the centre 4:5 (the feed's view), just under the karaoke line.
        const brandSvg = `<svg width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
          <text x="1040" y="1618" text-anchor="end" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="700"
            fill="#ffffff" fill-opacity="0.72" stroke="#000000" stroke-opacity="0.25" stroke-width="1">${escapeXml(brandLabel)}</text>
        </svg>`;
        const vBrand = path.join(workDir, "overlay-brand-9x16.png");
        await sharp(Buffer.from(brandSvg)).png().toFile(vBrand);
        vInputs.push("-i", vBrand);
        vFilter = "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuv420p[vb];[vb][2:v]overlay=0:0[vo]";
      }
      let vOut = "vo";
      if (karaoke) { vFilter += ";[vo]ass=short.ass[karaoke]"; vOut = "karaoke"; }
      // Admin films: our own ad graphic over the last 5 s of the Short (on top of the karaoke).
      const endCardPath = endCardFile(endCard);
      if (endCardPath && dur > 8) {
        const at = (dur - END_CARD_SECONDS).toFixed(2);
        vInputs.push("-loop", "1", "-t", String(dur), "-i", endCardPath);
        const n = vInputs.filter((a) => a === "-i").length - 1;
        vFilter += `;[${n}:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,format=yuva420p,`
          + `fade=t=in:st=${at}:d=0.5:alpha=1[ec];[${vOut}][ec]overlay=0:0:enable='gte(t,${at})'[withend]`;
        vOut = "withend";
      }
      await execFileAsync("ffmpeg", [
        "-y", "-v", "error",
        ...vInputs,
        "-filter_complex", vFilter,
        "-map", `[${vOut}]`, "-map", "1:a:0",
        "-af", `afade=t=out:st=${Math.max(0, dur - 1.5).toFixed(2)}:d=1.5`,
        "-c:v", "libx264", "-preset", "medium", "-crf", "24", "-maxrate", "2500k", "-bufsize", "5000k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-t", String(dur),
        reelsPath,
      ], { cwd: workDir });
    }

    // 3. Legacy: crop 9:16 and 1:1 directly from the 16:9 loop.
    if (allowShorts && !reelsPath) {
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
        "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest",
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
        "-c:v", "libx264", "-preset", "medium", "-crf", "26", "-maxrate", "1800k", "-bufsize", "3600k", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "320k", "-movflags", "+faststart", "-shortest",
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
      const previewPath = path.join(workDir, "preview.mp3");
      await execFileAsync("ffmpeg", ["-y", "-i", audioPath, "-t", "30", "-map", "0:a:0", "-c:a", "libmp3lame", "-b:a", "128k", previewPath]);
      uploaded.previewStoragePath = await uploadToSupabaseStorage({
        supabaseUrl,
        serviceRoleKey: supabaseServiceRoleKey,
        bucket: "audio",
        objectPath: `${orderId}/preview.mp3`,
        filePath: previewPath,
        contentType: "audio/mpeg",
      });
      if (reelsPath) {
        uploaded.reels9x16StoragePath = await uploadToSupabaseStorage({
          supabaseUrl,
          serviceRoleKey: supabaseServiceRoleKey,
          bucket: "video",
          objectPath: `${orderId}/short-9x16.mp4`,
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

    return { ok: true, orderId, durationSeconds: audioDur, titleOverlayApplied: Boolean(titlePath), uploaded };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

