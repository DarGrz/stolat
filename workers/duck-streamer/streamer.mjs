// "LIVE · Życie kaczki": a 24/7 vertical YouTube live of the duck from the clip library
// (story.json, exported from scripts/live-kaczka/story.ts). See README.md.
//
// Everything is local: the clips are read from the disk of the machine that streams, the progress
// is kept in a JSON file, and only the subscriber count comes from the YouTube Data API (the
// project's existing OAuth, 1 unit a minute).
// The only interaction are subscriber thresholds; reactions and events play by themselves.
//
// Like the concert streamer: one FFmpeg keeps the RTMP connection and only copies an MPEG-TS
// stream from its stdin; for each clip a short FFmpeg encodes the clip with the board into that
// pipe, its timestamps continuing where the previous clip ended. Every loop, transition and
// reaction starts and ends on the same frame, so clips follow each other with plain cuts.
import { spawn, execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { W, H, VIDEO_Y, VIDEO_H, renderBoard, renderWide, subsWord } from "./overlays.mjs";
import { hasYouTubeAccess, subscriberCount } from "./youtube.mjs";

const env = process.env;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const rtmp = (key) => (key ? `rtmp://a.rtmp.youtube.com/live2/${key}` : "");
/** Two broadcasts at once, as in the concert: horizontal (16:9, the film with a small overlay) and
 *  vertical (9:16, logo, film and the threshold card). Either may be left out. */
const OUTPUTS = [
  { name: "poziom", url: env.DUCK_OUTPUT || rtmp(env.YOUTUBE_DUCK_STREAM_KEY), encode: "wide" },
  { name: "pion", url: env.DUCK_VERTICAL_OUTPUT || rtmp(env.YOUTUBE_DUCK_VERTICAL_STREAM_KEY), encode: "tall" },
].filter((o) => o.url);
const CLIPS_DIR = path.resolve(HERE, env.DUCK_CLIPS_DIR || "../../scripts/live-kaczka/out-realne");
const STORY = path.resolve(HERE, env.DUCK_STORY || "story.json");
/** Clips never to play (bad ones waiting to be generated again): one id per line, # = comment. */
const EXCLUDE_FILE = path.resolve(HERE, env.DUCK_EXCLUDE_FILE || "wykluczone.txt");
/** The progress (never moves back) and what the stream is doing now. */
const STATE_FILE = path.resolve(HERE, env.DUCK_STATE_FILE || "stan-kaczki.json");
const SUBS_SECONDS = Number(env.DUCK_SUBS_SECONDS || 60);
/** A reaction on average every this many minutes (random 0.6–1.4×). 0 = none. */
const REACTION_EVERY_MINUTES = Number(env.DUCK_REACTION_EVERY_MINUTES ?? 3);
const EVENT_EVERY_MINUTES = Number(env.DUCK_EVENT_EVERY_MINUTES || 60);
const FIRST_EVENT_MINUTES = env.DUCK_FIRST_EVENT_MINUTES ? Number(env.DUCK_FIRST_EVENT_MINUTES) : null;
const EVENT_MINUTES = env.DUCK_EVENT_MINUTES ? Number(env.DUCK_EVENT_MINUTES) : null;
/** Event length (minutes) by kind, from HISTORIA.md; DUCK_EVENT_MINUTES overrides all. */
const EVENT_LENGTH = { prezent: 15, burza: 30, wysiadywanie: 20 };
/** Warn when this share of the way to the next threshold is behind us and its clips are missing. */
const WARN_SHARE = Number(env.DUCK_WARN_SHARE || 0.7);
const MAX_SECONDS = Number(env.DUCK_MAX_SECONDS || 0);
/** Test: simulated subscriber count "0@0,520@40,1010@120" (count@seconds since start). */
const FAKE_SUBS = parseTimed(env.DUCK_FAKE_SUBS);
/**
 * Seconds cut off the end of loops, reactions and event loops: they close with a 0.5 s cross-fade
 * into their first frame, and where the duck ends far from its start pose that fade shows two
 * ducks. Cut, the clip ends just before the fade and the next one starts with a small jump instead.
 * 0 (default) = play the whole clip.
 */
const TRIM_END = Number(env.DUCK_TRIM_END ?? 0);
/** A folder for preview pictures (podglad-poziom.jpg, podglad-pion.jpg), refreshed every second — the Mac app shows them. */
const PREVIEW_DIR = env.DUCK_PREVIEW_DIR ? path.resolve(env.DUCK_PREVIEW_DIR) : "";
const STATUS_MS = 15_000;
const FPS = 30;
const PART_GAP = 0.05;

const encode = (bitrate) => [
  "-c:v", "libx264", "-preset", env.DUCK_PRESET || "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p", "-r", String(FPS),
  "-g", String(FPS * 2), "-keyint_min", String(FPS * 2), "-sc_threshold", "0", "-bf", "0",
  "-b:v", bitrate, "-maxrate", bitrate, "-bufsize", `${parseInt(bitrate, 10) * 2}k`,
  "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
];
/** Horizontal: 1280×720 like the clips themselves; vertical: 1080×1920. */
const WIDE_W = 1280, WIDE_H = 720;
const ENCODE = { wide: encode(env.DUCK_BITRATE || "2500k"), tall: encode(env.DUCK_VERTICAL_BITRATE || "4500k") };

const log = (...args) => console.log(new Date().toISOString(), "[kaczka]", ...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** A random element, not the one played last (when there is a choice). */
const pickOther = (list, lastId) => pick(list.length > 1 ? list.filter((c) => c.id !== lastId) : list);
const jitter = (minutes) => minutes * (0.6 + Math.random() * 0.8) * 60_000;

function parseTimed(value) {
  if (!value) return null;
  return value.split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
    const at = s.lastIndexOf("@");
    return at < 0 ? { value: s, at: 0 } : { value: s.slice(0, at), at: Number(s.slice(at + 1)) || 0 };
  }).sort((a, b) => a.at - b.at);
}

if (!OUTPUTS.length) { console.error("Brak klucza transmisji: YOUTUBE_DUCK_STREAM_KEY (poziom) i/lub YOUTUBE_DUCK_VERTICAL_STREAM_KEY (pion), albo DUCK_OUTPUT / DUCK_VERTICAL_OUTPUT."); process.exit(1); }

const story = JSON.parse(await fs.readFile(STORY, "utf8"));
const STAGES = story.stages;
const CLIPS = story.clips;
const WORK = await fs.mkdtemp(path.join(os.tmpdir(), "kaczka-"));
const STARTED_AT = Date.now();
let stopping = false;

// ── State ──
const state = {
  reached: 0,
  shown: 0,
  subscribers: null,
  missingStage: null,
  warning: null,
  warnedFor: null,
  playing: null,
  nextReactionAt: STARTED_AT + jitter(REACTION_EVERY_MINUTES),
  lastReaction: null,
  /** The event running now: { title }. */
  event: null,
  nextEventAt: STARTED_AT + (FIRST_EVENT_MINUTES !== null ? FIRST_EVENT_MINUTES * 60_000 : jitter(EVENT_EVERY_MINUTES)),
  lastEvent: null,
  /** Recent notable moments (thresholds, transitions, missing clips, events), newest last. */
  history: [],
};
function note(kind, message) {
  log(message);
  state.history.push({ at: new Date().toISOString(), kind, message });
  if (state.history.length > 200) state.history.shift();
  void saveState();
}

const stageFor = (subs) => STAGES.filter((s) => s.subs <= subs).at(-1)?.subs ?? 0;
const stageName = (subs) => STAGES.find((s) => s.subs === subs)?.nazwa ?? String(subs);

// ── Clip files: rescanned every minute, so new clips start playing without a restart. ──
let files = new Set();
let excluded = new Set();
let scannedAt = 0;
const envExcluded = () => (env.DUCK_EXCLUDE || "").split(",").map((s) => s.trim()).filter(Boolean);
async function scanClips(force = false) {
  if (!force && Date.now() - scannedAt < 60_000) return;
  scannedAt = Date.now();
  try {
    const names = await fs.readdir(CLIPS_DIR);
    files = new Set(names.filter((n) => n.endsWith(".mp4") && !n.endsWith("-surowy.mp4")).map((n) => n.slice(0, -4)));
  } catch (error) {
    log(`nie mogę czytać ${CLIPS_DIR}: ${error.message}`);
  }
  let lines = [];
  try {
    lines = (await fs.readFile(EXCLUDE_FILE, "utf8")).split("\n").map((l) => l.replace(/#.*/, "").trim()).filter(Boolean);
  } catch { /* no file: nothing excluded */ }
  const next = new Set([...lines, ...envExcluded()]);
  if ([...next].join() !== [...excluded].join()) log(`wykluczone klipy: ${[...next].join(", ") || "brak"}`);
  excluded = next;
}
const has = (id) => Boolean(id) && files.has(id) && !excluded.has(id);
const clipFile = (id) => path.join(CLIPS_DIR, `${id}.mp4`);
const loopsOf = (subs) => CLIPS.filter((c) => c.type === "IDLE_LOOP" && c.subs === subs && has(c.id));
const transitionOf = (subs) => CLIPS.find((c) => c.type === "TRANSITION" && c.subs === subs);
/** A stage can be shown when its loops exist and (above 0) its transition. */
const stageReady = (subs) => loopsOf(subs).length > 0 && (subs === 0 || has(transitionOf(subs)?.id));
/** The stage's walk round the garden: its parts in order (-1, -2, …), only when all of them are there. */
function walkOf(subs) {
  const parts = CLIPS.filter((c) => c.type === "WALK" && c.subs === subs)
    .sort((a, b) => Number(a.id.split("-").at(-1)) - Number(b.id.split("-").at(-1)));
  return parts.length && parts.every((c) => has(c.id)) ? parts : null;
}
const reactionsOf = (subs) => CLIPS.filter((c) => c.type === "REACTION" && c.subs === subs && has(c.id));

/**
 * Events of a stage whose clips are ALL there (an incomplete event never plays):
 * start → loops → one of the endings (at random) → return, grouped by the id before "-start".
 */
function eventsOf(subs) {
  const out = [];
  for (const start of CLIPS.filter((c) => c.type === "EVENT" && c.subs === subs && c.id.endsWith("-start"))) {
    const prefix = start.id.slice(0, -"-start".length);
    const all = CLIPS.filter((c) => c.id === start.id || c.id.startsWith(`${prefix}-`));
    if (!all.every((c) => has(c.id))) continue;
    const loops = all.filter((c) => c.id.startsWith(`${prefix}-petla-`));
    const endings = all.filter((c) => c.id.startsWith(`${prefix}-koniec-`));
    if (!loops.length || !endings.length) continue;
    out.push({ prefix, kind: prefix.split("-")[1], title: start.trigger || start.tytul, start, loops, endings,
      back: all.find((c) => c.id === `${prefix}-powrot`) });
  }
  return out;
}

// ── State file: the progress (never moves back) and a status to look at (cat stan-kaczki.json). ──
async function loadState() {
  try {
    const saved = JSON.parse(await fs.readFile(STATE_FILE, "utf8"));
    state.reached = Math.max(0, Number(saved.reached) || 0);
    state.shown = Math.min(state.reached, Math.max(0, Number(saved.shown) || 0));
    if (Array.isArray(saved.history)) state.history = saved.history.slice(-200);
  } catch { /* first start */ }
  log(`stan z pliku ${STATE_FILE}: próg ${state.reached}, etap ${state.shown}`);
}
let saving = Promise.resolve();
function saveState() {
  const data = {
    reached: state.reached,
    shown: state.shown,
    subscribers: state.subscribers,
    playing: state.playing,
    missingStage: state.missingStage,
    warning: state.warning,
    savedAt: new Date().toISOString(),
    history: state.history,
  };
  // Written to a temporary file and renamed, so a crash never leaves half a file.
  saving = saving.then(async () => {
    const tmp = `${STATE_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data, null, 1));
    await fs.rename(tmp, STATE_FILE);
  }).catch((error) => log("nie mogę zapisać stanu:", error.message));
  return saving;
}
async function statusLoop() {
  while (!stopping) { await sleep(STATUS_MS); await saveState(); }
}

// ── Subscribers ──
function setSubscribers(n) {
  const before = state.subscribers;
  state.subscribers = n;
  if (n !== before) log(`subskrypcje: ${n}`);
  const stage = stageFor(n);
  if (stage > state.reached) {
    state.reached = stage;
    note("threshold", `Osiągnięty próg ${stage} (${n} ${subsWord(n)}): ${stageName(stage)}`);
  }
  checkWarning();
}

/** The next threshold is near (WARN_SHARE of the way) and its clips are not there: say so once. */
function checkWarning() {
  const next = STAGES.find((s) => s.subs > state.reached);
  if (!next || typeof state.subscribers !== "number") { state.warning = null; return; }
  const from = state.reached;
  const near = state.subscribers >= from + WARN_SHARE * (next.subs - from);
  if (!near || stageReady(next.subs)) { state.warning = null; return; }
  const left = next.subs - state.subscribers;
  state.warning = `Do progu ${next.subs} („${next.nazwa}”) brakuje ${left} ${subsWord(left)}, a jego klipów nie ma — wygeneruj je: `
    + `npx tsx --env-file=.env.local scripts/live-kaczka/make-realne.ts runda glowny ${next.subs} ${next.subs}`;
  if (state.warnedFor !== next.subs) { state.warnedFor = next.subs; note("warning", state.warning); }
}

async function subscribersLoop() {
  if (FAKE_SUBS) {
    for (const step of FAKE_SUBS) {
      await sleep(Math.max(0, STARTED_AT + step.at * 1000 - Date.now()));
      if (stopping) return;
      setSubscribers(Number(step.value));
    }
    return;
  }
  if (!hasYouTubeAccess()) { log("licznik subskrypcji wyłączony: brak YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN — historia stoi na obecnym etapie"); return; }
  while (!stopping) {
    try { setSubscribers(await subscriberCount()); }
    catch (error) { log("licznik subskrypcji:", error.message); }
    await sleep(SUBS_SECONDS * 1000);
  }
}

// ── Outputs (as in the concert streamer): for each broadcast one FFmpeg keeps the connection
// and only copies what the feeder writes. One feeder per clip encodes both pictures at once. ──
let feeder = null;
for (const o of OUTPUTS) Object.assign(o, { proc: null, offset: 0, startedAt: 0, failures: 0 });

function startOutput(o) {
  const toFile = !/^rtmps?:\/\//.test(o.url);
  const args = ["-hide_banner", "-loglevel", "warning", ...(toFile ? ["-y"] : []),
    "-re", "-f", "mpegts", "-i", "pipe:0", "-c", "copy", "-bsf:a", "aac_adtstoasc", "-f", "flv", o.url];
  const proc = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  proc.stdin.on("error", () => {});
  proc.on("exit", (code, signal) => {
    if (o.proc === proc) o.proc = null;
    if (!stopping) log(`${o.name}: połączenie zakończone (${code ?? signal}), wznowię z następnym klipem`);
  });
  o.proc = proc;
  o.offset = 0;
  o.startedAt = Date.now();
  log(`${o.name}: ${toFile ? `zapis do pliku ${o.url}` : "nadawanie na YouTube rozpoczęte"}`);
}

/** Reconnects a dropped broadcast; one that keeps dropping right away waits longer each time (to 60 s). */
function ensureOutput(o) {
  if (o.proc) return;
  o.failures = Date.now() - o.startedAt < 60000 ? o.failures + 1 : 0;
  if (o.failures && Date.now() < (o.retryAt ?? 0)) return;
  o.retryAt = Date.now() + Math.min(60000, 5000 * (o.failures + 1));
  startOutput(o);
}

/**
 * Encodes one clip into every live output. `parts(o)` gives that output's maps (video label, audio).
 * Resolves when written; every output's timestamps continue from its own offset.
 */
async function feed(inputs, filter, parts, previews = []) {
  OUTPUTS.forEach(ensureOutput);
  const live = OUTPUTS.filter((o) => o.proc);
  if (!live.length) { await sleep(5000); return { seconds: 0, killed: true }; }
  return new Promise((resolve) => {
    const args = ["-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:2", ...inputs, "-filter_complex", filter];
    live.forEach((o, i) => {
      args.push(...parts(o), "-shortest", ...ENCODE[o.encode],
        "-output_ts_offset", o.offset.toFixed(3), "-mpegts_flags", "+initial_discontinuity", "-f", "mpegts", `pipe:${i === 0 ? 1 : 3 + i - 1}`);
    });
    // Previews: one small JPEG a second, overwritten in place.
    for (const p of previews) args.push("-map", p.label, "-shortest", "-q:v", "5", "-update", "1", "-f", "image2", "-y", p.file);
    const stdio = ["ignore", "pipe", "pipe", ...live.slice(1).map(() => "pipe")];
    const proc = spawn("ffmpeg", args, { stdio });
    feeder = proc;
    let outUs = 0;
    let errors = "";
    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      for (const m of text.matchAll(/out_time_us=(\d+)/g)) outUs = Math.max(outUs, Number(m[1]));
      errors = (errors + text.replace(/^\w+=.*$/gm, "").trim()).slice(-1500);
    });
    const streams = live.map((o, i) => [o, proc.stdio[i === 0 ? 1 : 3 + i - 1], o.proc]);
    for (const [, out, target] of streams) { out.on("error", () => {}); out.pipe(target.stdin, { end: false }); }
    // "close", not "exit": only then has the tail of both pipes been read and passed on.
    proc.on("close", (code, signal) => {
      if (feeder === proc) feeder = null;
      for (const [o, out, target] of streams) {
        out.unpipe(target.stdin);
        if (o.proc === target) o.offset += outUs / 1e6 + PART_GAP;
      }
      if (code && !signal) log("błąd kodowania:", errors || `kod ${code}`);
      resolve({ seconds: outUs / 1e6, killed: Boolean(signal) });
    });
  });
}

const durationCache = new Map();
async function clipDuration(file) {
  if (!durationCache.has(file)) {
    try {
      const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
      durationCache.set(file, Number(stdout.trim()) || 0);
    } catch { durationCache.set(file, 0); }
  }
  return durationCache.get(file);
}
/** Clips that close with the cross-fade into their first frame (transitions do not). */
const closesWithFade = (clip) => clip.type === "IDLE_LOOP" || clip.type === "REACTION" || /-petla-/.test(clip.id);

const audioCache = new Map();
async function hasAudio(file) {
  if (!audioCache.has(file)) {
    try {
      const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
      audioCache.set(file, stdout.trim().length > 0);
    } catch { audioCache.set(file, false); }
  }
  return audioCache.get(file);
}

// The pictures are drawn again only when what they show changes.
let boardKey = "";
let boardFiles = null;
let boardCount = 0;
async function board() {
  const view = { stages: STAGES, shown: state.shown, reached: state.reached, subscribers: state.subscribers, event: state.event?.title ?? null };
  const key = JSON.stringify(view);
  if (key !== boardKey) {
    const n = boardCount++ % 4;
    const at = (name) => path.join(WORK, `${name}-${n}.png`);
    const [tall, wide] = await Promise.all([
      renderBoard(view, { board: at("board"), banner: at("banner") }),
      renderWide(view, at("wide"), WIDE_W, WIDE_H),
    ]);
    boardFiles = { ...tall, wide };
    boardKey = key;
  }
  return boardFiles;
}

// ── Sound: a continuous bed under the clips, so a cut between two clips is not heard. ──
// The bed is the loops' own garden-and-duck sound, shuffled and joined with long cross-fades into
// one file, played on from where the previous clip left it; under it a quiet live garden noise.
// Each clip's own sound fades in and out over a moment, so the cut falls on the bed alone.
const BED_VOLUME = Number(env.DUCK_BED_VOLUME ?? 0.6);
const NOISE_VOLUME = Number(env.DUCK_NOISE_VOLUME ?? 0.012);
const CLIP_FADE = 0.3;
const bed = { file: "", length: 0, pos: 0, key: "" };
async function buildBed() {
  const loops = loopsOf(state.shown);
  const key = loops.map((c) => c.id).join();
  if (!loops.length || key === bed.key || BED_VOLUME <= 0) return;
  const withSound = [];
  for (const c of loops) if (await hasAudio(clipFile(c.id))) withSound.push(c);
  if (!withSound.length) return;
  // Several rounds in random order (never the same twice in a row), about two minutes in all.
  const order = [];
  let total = 0;
  while (total < 120 || order.length < 4) {
    const c = pickOther(withSound, order.at(-1)?.id);
    order.push(c);
    total += Math.max(2, await clipDuration(clipFile(c.id)) - 1.5);
  }
  const file = path.join(WORK, `podklad-${Date.now()}.m4a`);
  const inputs = order.flatMap((c) => ["-i", clipFile(c.id)]);
  let filter = order.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[s${i}]`).join(";");
  let last = "s0";
  for (let i = 1; i < order.length; i++) { filter += `;[${last}][s${i}]acrossfade=d=1.5:c1=tri:c2=tri[x${i}]`; last = `x${i}`; }
  try {
    await promisify(execFile)("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...inputs, "-filter_complex", filter, "-map", `[${last}]`, "-c:a", "aac", "-b:a", "160k", file]);
    const length = await clipDuration(file);
    if (length < 5) return;
    Object.assign(bed, { file, length, pos: 0, key });
    log(`podkład dźwiękowy: ${order.length} fragmentów pętli, ${length.toFixed(0)} s`);
  } catch (error) {
    log(`nie mogę zrobić podkładu dźwiękowego: ${error.message.split("\n")[0]}`);
  }
}

/** Plays one clip: horizontal = the clip with a small overlay, vertical = the clip on the board. */
async function play(clip) {
  const file = clipFile(clip.id);
  const { board: bg, banner, wide } = await board();
  state.playing = { id: clip.id, type: clip.type, title: clip.tytul, since: new Date().toISOString() };
  const loopImage = (f) => ["-loop", "1", "-framerate", String(FPS), "-i", f];
  // Inputs: 0 clip, 1 board, 2 wide overlay, [3 banner], then the sound bed.
  const length = TRIM_END > 0 && closesWithFade(clip) ? await clipDuration(file) : 0;
  const cut = length > TRIM_END + 1 ? ["-t", (length - TRIM_END).toFixed(3)] : [];
  const inputs = [...cut, "-i", file, ...loopImage(bg), ...loopImage(wide), ...(banner ? loopImage(banner) : [])];
  const bedIndex = banner ? 4 : 3;
  const useBed = Boolean(bed.file);
  if (useBed) inputs.push("-stream_loop", "-1", "-ss", bed.pos.toFixed(3), "-i", bed.file);
  const seconds = cut.length ? Number(cut[1]) : await clipDuration(file);
  const clipSound = await hasAudio(file);
  const wants = new Set(OUTPUTS.map((o) => o.encode));
  const both = wants.has("wide") && wants.has("tall");
  let filter = `[0:v]fps=${FPS},setsar=1${both ? ",split=2[c1][c2]" : "[c1]"}`;
  let next = "c1";
  const take = () => { const t = next; next = "c2"; return t; };
  const previews = [];
  /** With a preview: the picture also goes, small and once a second, to a JPEG. */
  const tee = (label, name, width) => {
    if (!PREVIEW_DIR) return `[${label}]`;
    previews.push({ label: `[p${label}]`, file: path.join(PREVIEW_DIR, `podglad-${name}.jpg`) });
    return `,split=2[${label}][${label}x];[${label}x]fps=1,scale=${width}:-2[p${label}]`;
  };
  if (wants.has("wide")) {
    filter += `;[${take()}]scale=${WIDE_W}:${WIDE_H}[cw];[cw][2:v]overlay=0:0:shortest=1,format=yuv420p${tee("vw", "poziom", 640)}`;
  }
  if (wants.has("tall")) {
    filter += `;[1:v]scale=${W}:${H},setsar=1[bg];[${take()}]scale=${W}:${VIDEO_H}[ct];[bg][ct]overlay=0:${VIDEO_Y}:shortest=1[t1]`;
    filter += banner ? `;[t1][3:v]overlay=0:0:shortest=1,format=yuv420p${tee("vt", "pion", 360)}` : `;[t1]format=yuv420p${tee("vt", "pion", 360)}`;
  }
  // Sound: the clip's own (faded in and out) + the bed going on + quiet garden noise.
  const stereo = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo";
  const fadeOut = seconds > CLIP_FADE * 3 ? `,afade=t=out:st=${(seconds - CLIP_FADE).toFixed(3)}:d=${CLIP_FADE}` : "";
  filter += clipSound ? `;[0:a:0]${stereo},afade=t=in:d=${CLIP_FADE}${fadeOut}[ka]` : `;anullsrc=r=44100:cl=stereo,${stereo}[ka]`;
  const mix = ["[ka]"];
  if (useBed) { filter += `;[${bedIndex}:a]${stereo},volume=${BED_VOLUME}[kb]`; mix.push("[kb]"); }
  if (NOISE_VOLUME > 0) { filter += `;anoisesrc=r=44100:color=pink:amplitude=${NOISE_VOLUME},lowpass=f=1200,${stereo}[kn]`; mix.push("[kn]"); }
  filter += `;${mix.join("")}amix=inputs=${mix.length}:duration=first:normalize=0${both ? ",asplit=2[a1][a2]" : "[a1]"}`;
  const result = await feed(inputs, filter, (o) => ["-map", o.encode === "wide" ? "[vw]" : "[vt]", "-map", both && o.encode === "tall" ? "[a2]" : "[a1]"], previews);
  if (useBed && bed.length) bed.pos = (bed.pos + result.seconds + PART_GAP) % bed.length;
  return result;
}

// ── What plays next ──
let lastLoop = null;
async function playLoop() {
  const loops = loopsOf(state.shown);
  if (!loops.length) { log(`brak pętli etapu ${state.shown} — czekam na klipy`); await sleep(10_000); return; }
  // The walk round the garden (all its parts in order) is one more choice, like a loop.
  const walk = walkOf(state.shown);
  const choice = pickOther(walk ? [...loops, { id: "spacer", walk }] : loops, lastLoop);
  lastLoop = choice.id;
  if (!choice.walk) { await play(choice); return; }
  log(`spacer po ogrodzie: ${choice.walk.map((c) => c.id).join(" → ")}`);
  for (const part of choice.walk) {
    if (stopping || (await play(part)).killed) return;
  }
}

/** The next stage to show: reached, not shown yet. Without its clips: stay and report it. */
async function advanceStage() {
  const next = STAGES.find((s) => s.subs > state.shown && s.subs <= state.reached);
  if (!next) { state.missingStage = null; return false; }
  if (!stageReady(next.subs)) {
    if (state.missingStage !== next.subs) {
      state.missingStage = next.subs;
      const what = transitionOf(next.subs) ? `przejście ${transitionOf(next.subs).id} i pętle` : "nie ma ich jeszcze w story.ts";
      note("missing", `Próg ${next.subs} („${next.nazwa}”) osiągnięty, ale brakuje klipów (${what}) — zostaję na pętlach etapu ${state.shown}`);
    }
    return false;
  }
  state.missingStage = null;
  await play(transitionOf(next.subs));
  state.shown = next.subs;
  lastLoop = null;
  note("transition", `Przejście do etapu ${next.subs}: ${next.nazwa}`);
  return true;
}

/** Every few minutes (at random) the duck does something: a reaction, never the same twice in a row. */
async function playReaction() {
  if (!REACTION_EVERY_MINUTES || Date.now() < state.nextReactionAt) return false;
  state.nextReactionAt = Date.now() + jitter(REACTION_EVERY_MINUTES);
  const all = reactionsOf(state.shown);
  if (!all.length) return false;
  const clip = pickOther(all, state.lastReaction);
  state.lastReaction = clip.id;
  log(`reakcja: ${clip.tytul}`);
  await play(clip);
  return true;
}

async function playEvent() {
  if (Date.now() < state.nextEventAt) return false;
  state.nextEventAt = Date.now() + jitter(EVENT_EVERY_MINUTES);
  const events = eventsOf(state.shown);
  if (!events.length) return false;
  const ev = pick(events.length > 1 ? events.filter((e) => e.prefix !== state.lastEvent) : events);
  state.lastEvent = ev.prefix;
  const minutes = EVENT_MINUTES ?? EVENT_LENGTH[ev.kind] ?? 10;
  const endsAt = Date.now() + minutes * 60_000;
  note("event", `Wydarzenie: ${ev.title} (${minutes} min)`);
  state.event = { title: ev.title };
  await play(ev.start);
  let last = null;
  // The loops until the time is up, or sooner when a new threshold is waiting.
  while (!stopping && Date.now() < endsAt) {
    await scanClips();
    const waiting = STAGES.find((s) => s.subs > state.shown && s.subs <= state.reached);
    if (waiting && stageReady(waiting.subs)) break;
    const loop = pickOther(ev.loops, last);
    last = loop.id;
    await play(loop);
  }
  const ending = pick(ev.endings);
  log(`${ev.title}: zakończenie ${ending.tytul}`);
  await play(ending);
  if (ev.back) await play(ev.back);
  state.event = null;
  state.nextReactionAt = Math.max(state.nextReactionAt, Date.now() + jitter(REACTION_EVERY_MINUTES || 1));
  return true;
}

async function main() {
  log(`start: klipy z ${CLIPS_DIR}`);
  await scanClips(true);
  await loadState();
  if (PREVIEW_DIR) await fs.mkdir(PREVIEW_DIR, { recursive: true });
  if (!stageReady(state.shown)) {
    // E.g. the shown stage's clips were removed: the highest earlier stage that can play.
    const fallback = STAGES.filter((s) => s.subs <= state.shown && stageReady(s.subs)).at(-1);
    log(`etap ${state.shown} nie ma klipów — gram etap ${fallback?.subs ?? 0}`);
    state.shown = fallback?.subs ?? 0;
  }
  log(`etap ${state.shown}: ${loopsOf(state.shown).length} pętli${walkOf(state.shown) ? " + spacer" : ""}, ${reactionsOf(state.shown).length} reakcji, wydarzenia: ${eventsOf(state.shown).map((e) => e.title).join(", ") || "brak"}`);
  OUTPUTS.forEach(startOutput);
  void statusLoop();
  void subscribersLoop();
  if (MAX_SECONDS) setTimeout(() => { log(`koniec testu po ${MAX_SECONDS} s`); void shutdown(); }, MAX_SECONDS * 1000);

  while (!stopping) {
    await scanClips();
    checkWarning();
    await buildBed();
    if (await advanceStage()) continue;
    if (await playEvent()) continue;
    if (await playReaction()) continue;
    await playLoop();
  }
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopping = true;
  feeder?.kill("SIGTERM");
  state.playing = null;
  await saveState();
  await Promise.all(OUTPUTS.filter((o) => o.proc).map(async (o) => {
    const proc = o.proc;
    proc.stdin.end();
    await Promise.race([new Promise((r) => proc.once("exit", r)), sleep(15000)]);
    proc.kill("SIGTERM");
  }));
  await fs.rm(WORK, { recursive: true, force: true });
  log("koniec");
  process.exit(0);
}

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => { log(`${signal}: kończę`); void shutdown(); });
}

await main();
