// "Koncert życzeń" streamer: plays our published films one after another as one 24/7 live
// stream on YouTube. Runs on a VPS or any computer with Node 22 and FFmpeg (see README.md).
//
// One FFmpeg process keeps the RTMP connection and only copies an MPEG-TS stream from its
// stdin; for each song a short-lived FFmpeg encodes the card and the film (with the overlay)
// into that pipe, with timestamps continuing where the previous part ended. The next song is
// fetched and prepared while the current one plays, so there is no gap between songs.
import { spawn, execFile } from "node:child_process";
import { createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { W, H, VW, VFILM_H, VFILM_Y, renderCard, renderIdle, renderOverlay, renderPause, renderVerticalFrame } from "./overlays.mjs";

const env = process.env;
const API = (env.CONCERT_API || "https://stolatci.pl").replace(/\/$/, "");
const TOKEN = env.CONCERT_TOKEN || "";
const OUTPUT = env.CONCERT_OUTPUT || (env.YOUTUBE_STREAM_KEY ? `rtmp://a.rtmp.youtube.com/live2/${env.YOUTUBE_STREAM_KEY}` : "");
/** Optional second, vertical (9:16) live stream: its own YouTube stream key. */
const VERTICAL_OUTPUT = env.CONCERT_VERTICAL_OUTPUT
  || (env.YOUTUBE_VERTICAL_STREAM_KEY ? `rtmp://a.rtmp.youtube.com/live2/${env.YOUTUBE_VERTICAL_STREAM_KEY}` : "");
const TEST_FILES = (env.CONCERT_TEST_FILES || "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_SONGS = Number(env.CONCERT_MAX_SONGS || 0);
const CLIP_SECONDS = Number(env.CONCERT_CLIP_SECONDS || 0);
const CARD_SECONDS = 5;
const IDLE_SECONDS = Number(env.CONCERT_IDLE_SECONDS || 30);
const PAUSE_SECONDS = 10;
const HEARTBEAT_MS = 5000;
const FPS = 30;
const PART_GAP = 0.1;

const ENCODE = [
  "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-pix_fmt", "yuv420p", "-r", String(FPS),
  "-g", String(FPS * 2), "-keyint_min", String(FPS * 2), "-sc_threshold", "0", "-bf", "0",
  "-b:v", "2500k", "-maxrate", "2500k", "-bufsize", "5000k",
  "-c:a", "aac", "-b:a", "128k", "-ar", "44100", "-ac", "2",
];

const log = (...args) => console.log(new Date().toISOString(), "[koncert]", ...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (!OUTPUT) { console.error("Brak YOUTUBE_STREAM_KEY (albo CONCERT_OUTPUT)."); process.exit(1); }
if (!TEST_FILES.length && !TOKEN) { console.error("Brak CONCERT_TOKEN."); process.exit(1); }

const WORK = await fs.mkdtemp(path.join(os.tmpdir(), "koncert-"));
let stopping = false;

// ── Output: one FFmpeg that keeps the connection and copies what the feeders write. ──
let output = null;
/** Seconds of media already written to the current output (the next part starts here). */
let offset = 0;
let feeder = null;
let outputStartedAt = 0;
let failures = 0;
/** The vertical stream: a second FFmpeg that turns the same picture into 9:16 (null = none). */
let vertical = null;
let verticalFrame = null;

// Phones: our header on top, the whole 16:9 picture under it and the ad below (the picture
// from renderVerticalFrame). Its own timestamps start at 0, so it can restart at any moment.
function startVertical() {
  if (!VERTICAL_OUTPUT || !verticalFrame) return;
  const toFile = !/^rtmps?:\/\//.test(VERTICAL_OUTPUT);
  const filter = `[0:v]setpts=PTS-STARTPTS,scale=${VW}:${VFILM_H},setsar=1[film];`
    + `[1:v][film]overlay=0:${VFILM_Y}:shortest=1,format=yuv420p[v]`;
  const args = ["-hide_banner", "-loglevel", "error", ...(toFile ? ["-y"] : []),
    "-re", "-f", "mpegts", "-i", "pipe:0", "-loop", "1", "-framerate", String(FPS), "-i", verticalFrame,
    "-filter_complex", filter, "-map", "[v]", "-map", "0:a?", "-af", "asetpts=PTS-STARTPTS", ...ENCODE, "-r", String(FPS), "-f", "flv", VERTICAL_OUTPUT];
  const proc = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  proc.stdin.on("error", () => {});
  proc.on("exit", (code, signal) => {
    if (vertical === proc) vertical = null;
    if (!stopping) log(`pion: połączenie zakończone (${code ?? signal}), wznowię z następną częścią`);
  });
  vertical = proc;
  log(toFile ? `pion: zapis do pliku ${VERTICAL_OUTPUT}` : "pion: nadawanie na YouTube rozpoczęte");
}

function startOutput() {
  const toFile = !/^rtmps?:\/\//.test(OUTPUT);
  const args = ["-hide_banner", "-loglevel", "warning", ...(toFile ? ["-y"] : []),
    "-re", "-f", "mpegts", "-i", "pipe:0", "-c", "copy", "-bsf:a", "aac_adtstoasc", "-f", "flv", OUTPUT];
  const proc = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  proc.stdin.on("error", () => {});
  proc.on("exit", (code, signal) => {
    if (output === proc) output = null;
    if (!stopping) {
      log(`połączenie zakończone (${code ?? signal}), wznawiam`);
      // The part being fed was going into the closed pipe: drop it and continue.
      feeder?.kill("SIGTERM");
    }
  });
  output = proc;
  offset = 0;
  outputStartedAt = Date.now();
  log(toFile ? `zapis do pliku ${OUTPUT}` : "nadawanie na YouTube rozpoczęte");
  // The main picture starts anew: so does the vertical one.
  if (vertical) { const old = vertical; vertical = null; old.stdin.end(); old.kill("SIGTERM"); }
  startVertical();
}

/** Encodes one part into the output pipe; resolves when it has been written (or skipped). */
async function feed(inputs, filter, maps, extra = []) {
  if (!output) {
    // A connection that keeps dropping right away (wrong key, stream not set up): wait longer each time.
    failures = Date.now() - outputStartedAt < 60000 ? failures + 1 : 0;
    if (failures) await sleep(Math.min(60000, 5000 * failures));
    if (stopping) return { seconds: 0, killed: true };
    startOutput();
  }
  if (VERTICAL_OUTPUT && !vertical) startVertical();
  const target = output;
  const sinks = [target.stdin, vertical?.stdin].filter(Boolean);
  return new Promise((resolve) => {
    const args = ["-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:2",
      ...inputs, "-filter_complex", filter, ...maps, ...extra, ...ENCODE,
      // Each part starts its packet counters anew: marked, so the reader does not call it corrupt.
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
    for (const sink of sinks) proc.stdout.pipe(sink, { end: false });
    proc.on("exit", (code, signal) => {
      if (feeder === proc) feeder = null;
      for (const sink of sinks) proc.stdout.unpipe(sink);
      // The progress time does not include -output_ts_offset: it is this part's length. Audio runs
      // a few ms past the video, so the next part starts a little later (the viewer sees no gap).
      if (output === target) offset += outUs / 1e6 + PART_GAP;
      if (code && !signal) log("błąd kodowania:", errors || `kod ${code}`);
      resolve({ seconds: outUs / 1e6, killed: Boolean(signal) });
    });
  });
}

const hasAudio = async (file) => {
  try {
    const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", file]);
    return stdout.trim().length > 0;
  } catch { return false; }
};

const silence = ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"];

function playCard(png, seconds) {
  const fade = `fade=t=in:d=0.4,fade=t=out:st=${(seconds - 0.4).toFixed(2)}:d=0.4`;
  return feed(["-loop", "1", "-framerate", String(FPS), "-t", String(seconds), "-i", png, "-t", String(seconds), ...silence],
    `[0:v]scale=${W}:${H},setsar=1,format=yuv420p,${fade}[v]`, ["-map", "[v]", "-map", "1:a"]);
}

const duration = async (file) => {
  try {
    const { stdout } = await promisify(execFile)("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
    return Number(stdout.trim()) || 0;
  } catch { return 0; }
};

/**
 * The film's overlays with the next song and a minute countdown to it ("za 3 min" … "za chwilę"):
 * one picture per minute, each shown in its own time window. Without a next song: one overlay.
 */
async function filmOverlays(item, next, length) {
  if (!next || !length) {
    const file = path.join(item.dir, "overlay.png");
    await renderOverlay(item.song, file);
    return [{ file, from: null, to: null }];
  }
  const parts = [];
  for (let minutes = Math.ceil(length / 60); minutes >= 1; minutes--) {
    const from = Math.max(0, length - minutes * 60);
    const to = length - (minutes - 1) * 60;
    if (to <= 0) continue;
    const file = path.join(item.dir, `overlay-${minutes}.png`);
    await renderOverlay(item.song, file, { recipient: next.song.recipient, when: minutes > 1 ? `za ${minutes} min` : "za chwilę" });
    parts.push({ file, from: minutes === Math.ceil(length / 60) ? null : from, to: minutes === 1 ? null : to });
  }
  return parts;
}

async function playFilm(item, next) {
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${FPS}`;
  const limit = CLIP_SECONDS ? ["-t", String(CLIP_SECONDS)] : [];
  const length = CLIP_SECONDS && item.duration ? Math.min(CLIP_SECONDS, item.duration) : item.duration;
  const overlays = await filmOverlays(item, next, length);
  const audio = (await hasAudio(item.file)) ? ["-map", "0:a:0"] : ["-map", `${overlays.length + 1}:a`];
  const chain = overlays.map((o, i) => {
    const window = [o.from !== null ? `gte(t,${o.from.toFixed(2)})` : "", o.to !== null ? `lt(t,${o.to.toFixed(2)})` : ""].filter(Boolean).join("*");
    return `[b${i}][${i + 1}:v]overlay=0:0:shortest=1${window ? `:enable='${window}'` : ""}[b${i + 1}]`;
  });
  return feed(
    [...limit, "-i", item.file, ...overlays.flatMap((o) => ["-loop", "1", "-framerate", String(FPS), "-i", o.file]), ...silence],
    `[0:v]${fit}[b0];${chain.join(";")};[b${overlays.length}]format=yuv420p[v]`,
    ["-map", "[v]", ...audio],
    ["-shortest", "-af", "aresample=44100,aformat=channel_layouts=stereo", ...limit],
  );
}

// ── Songs: from the site's queue, or local files in test mode. ──
let testIndex = 0;
async function fetchSong() {
  if (TEST_FILES.length) {
    const file = TEST_FILES[testIndex++ % TEST_FILES.length];
    return { orderId: null, recipient: "Dla Zosi", details: "z okazji urodzin · od koleżanek z pracy", title: path.basename(file, path.extname(file)), localFile: file };
  }
  const res = await fetch(`${API}/api/concert/next`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(30000) });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`/api/concert/next HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

/** Fetches the next song, downloads its film and draws its pictures. null = nothing to play. */
async function prepare() {
  try {
    const song = await fetchSong();
    if (!song) return null;
    const id = song.orderId ?? `test-${testIndex}`;
    const dir = await fs.mkdtemp(path.join(WORK, "song-"));
    let file = song.localFile;
    if (!file) {
      file = path.join(dir, "film.mp4");
      const res = await fetch(song.videoUrl, { signal: AbortSignal.timeout(5 * 60 * 1000) });
      if (!res.ok || !res.body) throw new Error(`pobieranie filmu ${id}: HTTP ${res.status}`);
      await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
    }
    const card = path.join(dir, "card.png");
    const [length] = await Promise.all([duration(file), renderCard(song, card)]);
    log(`przygotowane: ${song.recipient} (${song.source ?? "test"})`);
    return { song, dir, file, card, duration: length };
  } catch (error) {
    log("nie udało się przygotować piosenki:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** One song at a time from the site, so two never ask at once (the site could give both the same film). */
let preparing = Promise.resolve();
function prepareNext() {
  const item = preparing.then(() => prepare());
  preparing = item.catch(() => undefined);
  const box = { done: false, value: null, promise: item };
  item.then((value) => { box.done = true; box.value = value; });
  return box;
}

// ── Heartbeat: tells the site what plays now; the admin's "skip" stops the current film and
// "pause" stops it too (it plays again from the start once resumed) and shows the break card. ──
let playing = null;
let paused = false;
/** Why the current part was stopped: "skip" or "pause". */
let interrupt = null;
/** What plays now: "song" (card or film), "pause" (the break card) or "idle". */
let showing = "idle";
/** The admin's switch-off timer: the stream ends at that time. A time already past when this
 *  streamer started is an old timer and is ignored, so starting again later just works. */
const STARTED_AT = Date.now();
/** Exit code for "ended by the timer": the Mac app does not restart the streamer after it. */
const TIMER_EXIT = 3;
let exitCode = 0;
async function heartbeatLoop() {
  if (TEST_FILES.length) return;
  while (!stopping) {
    try {
      const res = await fetch(`${API}/api/concert/heartbeat`, {
        method: "POST",
        headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
        body: JSON.stringify({ playing }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const state = await res.json();
        const stop = state.stopAt ? Date.parse(state.stopAt) : NaN;
        if (stop > STARTED_AT && Date.now() >= stop && !stopping) {
          log(`timer z panelu: koniec transmisji (${new Date(stop).toLocaleTimeString("pl-PL")})`);
          exitCode = TIMER_EXIT;
          void shutdown();
          return;
        }
        const wasPaused = paused;
        paused = Boolean(state.paused);
        if (paused && !wasPaused) {
          log("pauza (panel admina)");
          if (showing === "song" && feeder) { interrupt = "pause"; feeder.kill("SIGTERM"); }
        } else if (!paused && wasPaused) {
          log("wznawiam (panel admina)");
          if (showing === "pause" && feeder) feeder.kill("SIGTERM");
        } else if (state.skipRequestedAt && playing && state.skipRequestedAt > playing.since && showing === "song" && feeder) {
          log("pomijam piosenkę (panel admina)");
          interrupt = "skip";
          feeder.kill("SIGTERM");
        }
      }
    } catch { /* the site is unreachable for a moment: the stream goes on */ }
    await sleep(HEARTBEAT_MS);
  }
}

async function main() {
  log(`start: ${TEST_FILES.length ? `tryb testowy (${TEST_FILES.length} plików)` : API}`);
  const idle = path.join(WORK, "idle.png");
  const pauseCard = path.join(WORK, "pause.png");
  verticalFrame = VERTICAL_OUTPUT ? path.join(WORK, "vertical.png") : null;
  await Promise.all([renderIdle(idle), renderPause(pauseCard), verticalFrame && renderVerticalFrame(verticalFrame, env.CONCERT_PRICE || undefined)]);
  startOutput();
  void heartbeatLoop();

  // Two songs ahead: while one plays, the next is already downloaded, so its name and the
  // countdown to it can be on the film.
  let played = 0;
  const ahead = [prepareNext(), prepareNext()];
  let replay = null;
  while (!stopping) {
    if (paused) {
      playing = null;
      showing = "pause";
      await playCard(pauseCard, PAUSE_SECONDS);
      continue;
    }
    let item = replay;
    replay = null;
    if (!item) {
      item = await ahead.shift().promise;
      if (stopping) break;
      played++;
      const last = MAX_SONGS > 0 && played >= MAX_SONGS;
      ahead.push(last ? { done: true, value: null, promise: Promise.resolve(null) } : prepareNext());
      if (!item) {
        if (last) break;
        playing = null;
        showing = "idle";
        await playCard(idle, IDLE_SECONDS);
        continue;
      }
      item.last = last;
    }
    playing = item.song.orderId ? { orderId: item.song.orderId, since: new Date().toISOString() } : null;
    showing = "song";
    interrupt = null;
    log(`gra: ${item.song.recipient} — ${item.song.title}`);
    await playCard(item.card, CARD_SECONDS);
    if (!stopping && !interrupt) {
      const next = ahead[0].done ? ahead[0].value : null;
      await playFilm(item, next);
    }
    showing = "idle";
    if (interrupt === "pause") { replay = item; continue; }
    await fs.rm(item.dir, { recursive: true, force: true });
    if (item.last) break;
  }
  await shutdown();
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  stopping = true;
  feeder?.kill("SIGTERM");
  if (vertical) {
    const proc = vertical;
    proc.stdin.end();
    void Promise.race([new Promise((r) => proc.once("exit", r)), sleep(15000)]).then(() => proc.kill("SIGTERM"));
  }
  if (output) {
    const proc = output;
    proc.stdin.end();
    await Promise.race([new Promise((r) => proc.once("exit", r)), sleep(15000)]);
    proc.kill("SIGTERM");
  }
  await fs.rm(WORK, { recursive: true, force: true });
  log("koniec");
  process.exit(exitCode);
}

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, () => { log(`${signal}: kończę`); void shutdown(); });
}

await main();
