#!/usr/bin/env node
/**
 * Local ad maker for StoLatCi.pl (Meta Ads / TikTok, 9:16, ~21 s).
 *
 *   node --env-file=.env.local scripts/ad/make-ad.mjs generate --draft   # 480p preview (~$2)
 *   node --env-file=.env.local scripts/ad/make-ad.mjs generate --720     # 720p (~$4.40)
 *   node --env-file=.env.local scripts/ad/make-ad.mjs generate --final   # 1080p (~$11)
 *   node scripts/ad/make-ad.mjs assemble --draft|--720|--final
 *
 * Seedance 2.5 (Kie.ai, key KIE_API_SEEDANCE) films the lifestyle shots; the product shot is a
 * real StoLatCi film (scripts/ad/out/product-9x16.mp4, a 9:16 short from the admin panel) whose
 * song is also the soundtrack, so its karaoke stays in sync. Polish captions are drawn by sharp
 * (AI video never gets Polish lettering right). Clips already downloaded are kept, so a re-run
 * only generates what is missing (delete a shot's .mp4 to redo it).
 */
import { mkdir, writeFile, readFile, access, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const PRODUCT = path.join(ROOT, "scripts/ad/out/product-9x16.mp4");
const W = 1080, H = 1920, FPS = 30, XF = 0.45; // crossfade between shots (s)

// Palette of the new StoLatCi cards: burgundy, ivory, gold.
const C = { wine: "#4a0f1c", wineDeep: "#2a0710", ivory: "#fbf3e4", gold: "#d9b26a", goldLight: "#f1d79c" };

const STYLE =
  "Vertical 9:16 premium cinematic commercial, shot on a full-frame cinema camera with a 50mm lens, shallow depth of field, " +
  "soft golden light, rich burgundy, ivory and warm gold colour palette, elegant refined interior, gentle slow dolly camera movement, " +
  "realistic skin, hands and faces, tasteful and heart-warming. " +
  "No on-screen text, no captions, no subtitles, no logos, no watermarks. No children.";
const MAN =
  "a distinguished Polish gentleman in his mid-sixties with neatly combed silver hair and a short trimmed grey beard, " +
  "wearing a navy merino cardigan over a crisp white shirt";

/** The ad, in order. `seedance` shots are generated; `product` is cut from our real film. */
const SHOTS = [
  {
    id: "s1-hook", kind: "seedance", seconds: 5,
    prompt: `${STYLE} Morning in an elegant living room with a burgundy velvet armchair, bookshelves and sunlight through sheer curtains. ` +
      `${MAN} sits in the armchair holding a porcelain espresso cup. His smartphone on the side table lights up with a soft chime. ` +
      "He sets the cup down, picks up the phone, puts on his reading glasses and looks at the screen with gentle curiosity. " +
      "The phone screen faces away from the camera.",
    caption: { lines: ["Dostał dziś wiadomość,", "której się nie spodziewał…"], y: 0.6 },
  },
  {
    id: "s2-reaction", kind: "seedance", seconds: 4, continueFrom: "s1-hook",
    prompt: `${STYLE} Close-up of the same gentleman looking at his phone. A warm smile spreads across his face, he is deeply moved, ` +
      "laughs softly and wipes a happy tear from the corner of his eye. Golden window light. The phone screen faces away from the camera.",
    caption: { lines: ["Piosenkę o sobie.", "Z własnym imieniem."], y: 0.6 },
  },
  {
    id: "s3-product", kind: "product", seconds: 8,
    caption: { lines: ["Piosenka i teledysk tylko dla niego"], y: 0.022, small: true },
  },
  {
    id: "s4-party", kind: "seedance", seconds: 5, referenceFrom: "s1-hook",
    prompt: `${STYLE} Evening, an elegant dining room in burgundy and gold, candlelight and warm fairy lights. The same gentleman (${MAN}) ` +
      "sits at the head of a beautifully set table, surrounded by his smiling adult family and friends who raise crystal champagne glasses to toast him. " +
      "A cream birthday cake with lit candles stands in front of him; he laughs with joy and raises his glass. Plain cake without any writing or numbers.",
    caption: { lines: ["Na urodziny, imieniny", "i każdą ważną okazję"], y: 0.6 },
    endCard: 2.2,
  },
];

const mode = process.argv.includes("--final") ? "final" : process.argv.includes("--720") ? "final-720" : "draft";
const RESOLUTION = { final: "1080p", "final-720": "720p", draft: "480p" }[mode];
const OUT = path.join(ROOT, "scripts/ad/out", mode);
const KIE = "https://api.kie.ai/api/v1/jobs";
const key = process.env.KIE_API_SEEDANCE || process.env.KIE_API_KEY;

const exists = (p) => access(p).then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

async function kie(url, init) {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...init?.headers } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.code !== 200) throw new Error(`Kie ${res.status}/${json.code}: ${json.msg ?? "?"}`);
  return json.data;
}

async function seedance(shot, extra) {
  const input = {
    prompt: shot.prompt,
    aspect_ratio: "9:16",
    resolution: RESOLUTION,
    duration: shot.seconds,
    generate_audio: false,
    return_last_frame: true,
    ...(mode === "draft" ? { draft: true } : {}),
    ...extra,
    // Kie: first-frame tasks only accept the adaptive ratio (it follows the 9:16 frame).
    ...(extra.first_frame_url ? { aspect_ratio: "adaptive" } : {}),
  };
  const { taskId } = await kie(`${KIE}/createTask`, { method: "POST", body: JSON.stringify({ model: "bytedance/seedance-2-5", input }) });
  log(shot.id, "task", taskId);
  const started = Date.now();
  for (let wait = 3000; ; wait = Math.min(wait * 1.5, 20000)) {
    await sleep(wait);
    const d = await kie(`${KIE}/recordInfo?taskId=${encodeURIComponent(taskId)}`);
    if (d.state === "success") {
      const r = JSON.parse(d.resultJson);
      log(shot.id, "done in", Math.round((Date.now() - started) / 1000), "s, credits", d.creditsConsumed ?? "?");
      return { video: r.resultUrls[0], lastFrame: [].concat(r.lastFrameUrl ?? [])[0] };
    }
    if (d.state === "fail") throw new Error(`${shot.id}: ${d.failCode} ${d.failMsg}`);
    if (Date.now() - started > 25 * 60_000) throw new Error(`${shot.id}: timeout`);
  }
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status}`);
  await writeFile(file, Buffer.from(await res.arrayBuffer()));
}

async function generate() {
  if (!key) throw new Error("Brak KIE_API_SEEDANCE / KIE_API_KEY (uruchom z --env-file=.env.local).");
  await mkdir(OUT, { recursive: true });
  const metaFile = path.join(OUT, "meta.json");
  const meta = (await exists(metaFile)) ? JSON.parse(await readFile(metaFile, "utf8")) : {};
  const save = () => writeFile(metaFile, JSON.stringify(meta, null, 2));

  const run = async (shot) => {
    const file = path.join(OUT, `${shot.id}.mp4`);
    if (await exists(file)) return log(shot.id, "already there");
    let extra = {};
    if (shot.continueFrom) extra = { first_frame_url: meta[shot.continueFrom]?.lastFrame };
    if (shot.referenceFrom) extra = { reference_image_urls: [meta[shot.referenceFrom]?.lastFrame], omni_reference_task_type: "reference" };
    if (Object.values(extra).some((v) => !v || (Array.isArray(v) && !v[0]))) {
      log(shot.id, "no frame from the previous shot (older than 14 days?) — text only");
      extra = {};
    }
    const r = await seedance(shot, extra);
    await download(r.video, file);
    meta[shot.id] = r;
    await save();
  };

  const [first, ...rest] = SHOTS.filter((s) => s.kind === "seedance");
  await run(first);
  const results = await Promise.allSettled(rest.map(run));
  const failed = results.filter((r) => r.status === "rejected");
  for (const f of failed) console.error("BŁĄD:", f.reason.message);
  if (failed.length) process.exitCode = 1;
}

// ---------- look: captions and end card ----------

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const SERIF = "Didot, 'Bodoni 72', Georgia, serif";
const ITALIC = "Georgia, 'Hoefler Text', serif";

/** Gold hairline with a small diamond in the middle. */
const ornament = (cx, y, half) =>
  `<g stroke="${C.gold}" stroke-width="2" fill="${C.gold}">
     <line x1="${cx - half}" y1="${y}" x2="${cx - 18}" y2="${y}"/><line x1="${cx + 18}" y1="${y}" x2="${cx + half}" y2="${y}"/>
     <path d="M ${cx} ${y - 9} L ${cx + 9} ${y} L ${cx} ${y + 9} L ${cx - 9} ${y} Z" stroke="none"/>
   </g>`;

async function captionPng({ lines, y, small }, file) {
  const size = small ? 44 : 76;
  const lh = size * 1.22;
  const top = Math.round(H * y);
  const textTop = top + (small ? 22 : 40);
  const blockH = lines.length * lh + (small ? 44 : 90);
  // Soft dark veil behind the words instead of a hard box: reads as premium, keeps the picture.
  const veil = small
    ? `<rect x="${W / 2 - 430}" y="${top}" width="860" height="${blockH}" rx="${blockH / 2}" fill="${C.wineDeep}" fill-opacity="0.72" stroke="${C.gold}" stroke-opacity="0.7" stroke-width="2"/>`
    : `<defs><radialGradient id="v" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#140306" stop-opacity="0.78"/><stop offset="1" stop-color="#140306" stop-opacity="0"/></radialGradient></defs>
       <ellipse cx="${W / 2}" cy="${top + blockH / 2}" rx="${W * 0.62}" ry="${blockH * 0.95}" fill="url(#v)"/>`;
  const text = lines
    .map((l, i) => `<text x="${W / 2}" y="${textTop + size * 0.85 + i * lh}" text-anchor="middle">${esc(l)}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    ${veil}
    <g font-family="${small ? ITALIC : SERIF}" font-style="${small ? "italic" : "normal"}" font-size="${size}" fill="${C.ivory}">${text}</g>
    ${small ? "" : ornament(W / 2, Math.round(textTop + lines.length * lh + 28), 150)}
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

async function endCardPng(file) {
  const cx = W / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${C.wine}"/><stop offset="1" stop-color="${C.wineDeep}"/></radialGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.goldLight}"/><stop offset="1" stop-color="${C.gold}"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)" fill-opacity="0.94"/>
    <rect x="60" y="60" width="${W - 120}" height="${H - 120}" fill="none" stroke="${C.gold}" stroke-opacity="0.55" stroke-width="2"/>
    <rect x="76" y="76" width="${W - 152}" height="${H - 152}" fill="none" stroke="${C.gold}" stroke-opacity="0.3" stroke-width="1"/>
    <text x="${cx}" y="720" text-anchor="middle" font-family="${ITALIC}" font-style="italic" font-size="58" fill="${C.ivory}">Piosenka i teledysk z imieniem</text>
    ${ornament(cx, 790, 220)}
    <text x="${cx}" y="935" text-anchor="middle" font-family="${SERIF}" font-size="150" fill="url(#gold)">StoLatCi.pl</text>
    ${ornament(cx, 1010, 220)}
    <text x="${cx}" y="1130" text-anchor="middle" font-family="${SERIF}" font-size="78" fill="${C.ivory}">29 zł</text>
    <text x="${cx}" y="1210" text-anchor="middle" font-family="${ITALIC}" font-style="italic" font-size="46" fill="${C.goldLight}">gotowe zwykle w kilka minut</text>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
}

// ---------- assembly ----------

const ff = (args) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { stdio: "inherit" });
const norm = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},fps=${FPS},setsar=1`;
// Gentle warm grade + vignette for the generated shots, so they sit with the film's palette.
const grade = "eq=contrast=1.05:saturation=1.06:gamma=0.98,colorbalance=rs=0.03:bs=-0.03:rm=0.02,vignette=angle=PI/5";

async function assemble() {
  if (!(await exists(PRODUCT))) throw new Error(`Brak ${path.relative(ROOT, PRODUCT)} (krótki film 9:16 z panelu).`);
  const tmp = path.join(OUT, "tmp");
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });

  const parts = [];
  let start = 0; // where each shot begins in the finished ad
  for (const [i, shot] of SHOTS.entries()) {
    const src = shot.kind === "product" ? PRODUCT : path.join(OUT, `${shot.id}.mp4`);
    if (!(await exists(src))) throw new Error(`Brak ujęcia ${shot.id} — najpierw "generate".`);
    const d = shot.seconds;
    const cap = path.join(tmp, `cap-${i}.png`);
    await captionPng(shot.caption, cap);
    const capEnd = d - (shot.endCard ?? 0);
    // The product shot is cut at the same moment of the song that plays under it (karaoke in sync).
    const inputs = ["-ss", String(shot.kind === "product" ? start : 0), "-t", String(d), "-i", src, "-loop", "1", "-t", String(d), "-i", cap];
    let f = `[0:v]${norm}${shot.kind === "seedance" ? "," + grade : ""},tpad=stop_mode=clone:stop_duration=2,trim=0:${d},setpts=PTS-STARTPTS[v];` +
      `[1:v]format=rgba,fade=in:st=0.35:d=0.45:alpha=1,fade=out:st=${capEnd - 0.5}:d=0.4:alpha=1[cap];[v][cap]overlay=0:0`;
    if (shot.endCard) {
      const card = path.join(tmp, "end.png");
      await endCardPng(card);
      inputs.push("-loop", "1", "-t", String(d), "-i", card);
      f += `[c0];[2:v]format=rgba,fade=in:st=${capEnd}:d=0.5:alpha=1[e];[c0][e]overlay=0:0`;
    }
    f += ",format=yuv420p[c]";
    const part = path.join(tmp, `part-${i}.mp4`);
    ff([...inputs, "-filter_complex", f, "-map", "[c]", "-t", String(d), "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "16", part]);
    parts.push({ file: part, d });
    start += d - XF;
  }

  // Crossfade chain.
  const total = parts.reduce((s, p) => s + p.d, 0) - XF * (parts.length - 1);
  const inputs = parts.flatMap((p) => ["-i", p.file]);
  let chain = "", prev = "[0:v]", offset = 0;
  for (let i = 1; i < parts.length; i++) {
    offset += parts[i - 1].d - XF;
    chain += `${prev}[${i}:v]xfade=transition=fade:duration=${XF}:offset=${offset.toFixed(3)}[x${i}];`;
    prev = `[x${i}]`;
  }
  const out = path.join(OUT, `stolatci-reklama-9x16-${mode}.mp4`);
  const a = parts.length; // audio input index
  ff([...inputs, "-i", PRODUCT, "-filter_complex",
    `${chain}[${a}:a]apad,atrim=0:${total},afade=t=in:d=0.4,afade=t=out:st=${(total - 1.8).toFixed(2)}:d=1.8,loudnorm=I=-14:TP=-1.5[a]`,
    "-map", prev, "-map", "[a]", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", "-t", total.toFixed(3), out]);
  log("gotowe:", path.relative(ROOT, out), `(${total.toFixed(1)} s)`);
}

const cmd = process.argv[2];
if (cmd === "generate") await generate();
else if (cmd === "assemble") await assemble();
else console.log("Użycie: make-ad.mjs generate|assemble --draft|--final");
