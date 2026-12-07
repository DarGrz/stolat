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
import { W, H, VIDEO_Y, VIDEO_H, renderBoard, subsWord } from "./overlays.mjs";
import { hasYouTubeAccess, subscriberCount } from "./youtube.mjs";

const env = process.env;
const HERE = path.dirname(new URL(import.meta.url).pathname);
const OUTPUT = env.DUCK_OUTPUT || (env.YOUTUBE_DUCK_STREAM_KEY ? `rtmp://a.rtmp.youtube.com/live2/${env.YOUTUBE_DUCK_STREAM_KEY}` : "");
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
const STATUS_MS = 15_000;
const FPS = 30;
const PART_GAP = 0.03;

const ENCODE = [
  "-c:v", "libx264", "-preset", env.DUCK_PRESET || "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p", "-r", String(FPS),
  "-g", String(FPS * 2), "-keyint_min", String(FPS * 2), "-sc_threshold", "0", "-bf", "0",
  "-b:v", env.DUCK_BITRATE || "4500k", "-maxrate", env.DUCK_BITRATE || "4500k", "-bufsize", "9000k",
  "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
];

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

if (!OUTPUT) { console.error("Brak YOUTUBE_DUCK_STREAM_KEY (albo DUCK_OUTPUT)."); process.exit(1); }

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

// ── Output (as in the concert streamer) ──
let output = null;
let offset = 0;
let feeder = null;
let outputStartedAt = 0;
let failures = 0;

function startOutput() {
  const toFile = !/^rtmps?:\/\//.test(OUTPUT);
  const args = ["-hide_banner", "-loglevel", "warning", ...(toFile ? ["-y"] : []),
    "-re", "-f", "mpegts", "-i", "pipe:0", "-c", "copy", "-bsf:a", "aac_adtstoasc", "-f", "flv", OUTPUT];
  const proc = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  proc.stdin.on("error", () => {});
  proc.on("exit", (code, signal) => {
    if (output === proc) output = null;
    if (!stopping) { log(`połączenie zakończone (${code ?? signal}), wznawiam`); feeder?.kill("SIGTERM"); }
  });
  output = proc;
  offset = 0;
  outputStartedAt = Date.now();
  log(toFile ? `zapis do pliku ${OUTPUT}` : "nadawanie na YouTube rozpoczęte");
}

async function feed(inputs, filter, maps, extra = []) {
  if (!output) {
    failures = Date.now() - outputStartedAt < 60000 ? failures + 1 : 0;
    if (failures) await sleep(Math.min(60000, 5000 * failures));
    if (stopping) return { seconds: 0, killed: true };
    startOutput();
  }
  const target = output;
  return new Promise((resolve) => {
    const args = ["-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:2",
      ...inputs, "-filter_complex", filter, ...maps, ...extra, ...ENCODE,
      "-output_ts_offset", offset.toFixed(3), "-mpegts_flags", "+initial_discontinuity", "-f", "mpegts", "pipe:1"];
    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    feeder = proc;
    let outUs = 0;
    let errors = "";
    proc.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      for (const m of text.matchAll(/out_time_us=(\d+)/g)) outUs = Math.max(outUs, Number(m[1]));
      errors = (errors + text.replace(/^\w+=.*$/gm, "").trim()).slice(-1500);
    });
    proc.stdout.on("error", () => {});
    proc.stdout.pipe(target.stdin, { end: false });
    proc.on("exit", (code, signal) => {
      if (feeder === proc) feeder = null;
      proc.stdout.unpipe(target.stdin);
      if (output === target) offset += outUs / 1e6 + PART_GAP;
      if (code && !signal) log("błąd kodowania:", errors || `kod ${code}`);
      resolve({ seconds: outUs / 1e6, killed: Boolean(signal) });
    });
  });
}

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

// The board is drawn again only when what it shows changes.
let boardKey = "";
let boardFiles = null;
let boardCount = 0;
async function board() {
  const view = { stages: STAGES, shown: state.shown, subscribers: state.subscribers, event: state.event?.title ?? null };
  const key = JSON.stringify(view);
  if (key !== boardKey) {
    const n = boardCount++ % 4;
    boardFiles = await renderBoard(view, { board: path.join(WORK, `board-${n}.png`), banner: path.join(WORK, `banner-${n}.png`) });
    boardKey = key;
  }
  return boardFiles;
}

const silence = ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"];

/** Plays one clip with the board around it. */
async function play(clip) {
  const file = clipFile(clip.id);
  const { board: bg, banner } = await board();
  state.playing = { id: clip.id, type: clip.type, title: clip.tytul, since: new Date().toISOString() };
  const loopImage = (f) => ["-loop", "1", "-framerate", String(FPS), "-i", f];
  const inputs = ["-i", file, ...loopImage(bg), ...(banner ? loopImage(banner) : []), ...silence];
  const silenceIndex = banner ? 3 : 2;
  let filter = `[1:v]scale=${W}:${H},setsar=1[bg];[0:v]scale=${W}:${VIDEO_H},setsar=1,fps=${FPS}[vid];[bg][vid]overlay=0:${VIDEO_Y}:shortest=1[a1]`;
  filter += banner ? `;[a1][2:v]overlay=0:0:shortest=1,format=yuv420p[v]` : `;[a1]format=yuv420p[v]`;
  const audio = (await hasAudio(file)) ? ["-map", "0:a:0"] : ["-map", `${silenceIndex}:a`];
  return feed(inputs, filter, ["-map", "[v]", ...audio], ["-shortest", "-af", "aresample=44100,aformat=channel_layouts=stereo"]);
}

// ── What plays next ──
let lastLoop = null;
async function playLoop() {
  const loops = loopsOf(state.shown);
  if (!loops.length) { log(`brak pętli etapu ${state.shown} — czekam na klipy`); await sleep(10_000); return; }
  const choice = pickOther(loops, lastLoop);
  lastLoop = choice.id;
  await play(choice);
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
  if (!stageReady(state.shown)) {
    // E.g. the shown stage's clips were removed: the highest earlier stage that can play.
    const fallback = STAGES.filter((s) => s.subs <= state.shown && stageReady(s.subs)).at(-1);
    log(`etap ${state.shown} nie ma klipów — gram etap ${fallback?.subs ?? 0}`);
    state.shown = fallback?.subs ?? 0;
  }
  log(`etap ${state.shown}: ${loopsOf(state.shown).length} pętli, ${reactionsOf(state.shown).length} reakcji, wydarzenia: ${eventsOf(state.shown).map((e) => e.title).join(", ") || "brak"}`);
  startOutput();
  void statusLoop();
  void subscribersLoop();
  if (MAX_SECONDS) setTimeout(() => { log(`koniec testu po ${MAX_SECONDS} s`); void shutdown(); }, MAX_SECONDS * 1000);

  while (!stopping) {
    await scanClips();
    checkWarning();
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
  if (output) {
    const proc = output;
    proc.stdin.end();
    await Promise.race([new Promise((r) => proc.once("exit", r)), sleep(15000)]);
    proc.kill("SIGTERM");
  }
  await fs.rm(WORK, { recursive: true, force: true });
  log("koniec");
  process.exit(0);
}

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => { log(`${signal}: kończę`); void shutdown(); });
}

await main();
