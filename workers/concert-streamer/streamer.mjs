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
import { W, H, renderCard, renderIdle, renderOverlay } from "./overlays.mjs";

const env = process.env;
const API = (env.CONCERT_API || "https://stolatci.pl").replace(/\/$/, "");
const TOKEN = env.CONCERT_TOKEN || "";
const OUTPUT = env.CONCERT_OUTPUT || (env.YOUTUBE_STREAM_KEY ? `rtmp://a.rtmp.youtube.com/live2/${env.YOUTUBE_STREAM_KEY}` : "");
const TEST_FILES = (env.CONCERT_TEST_FILES || "").split(",").map((s) => s.trim()).filter(Boolean);
const MAX_SONGS = Number(env.CONCERT_MAX_SONGS || 0);
const CLIP_SECONDS = Number(env.CONCERT_CLIP_SECONDS || 0);
const CARD_SECONDS = 5;
const IDLE_SECONDS = Number(env.CONCERT_IDLE_SECONDS || 30);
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
  const target = output;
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
    proc.stdout.pipe(target.stdin, { end: false });
    proc.on("exit", (code, signal) => {
      if (feeder === proc) feeder = null;
      proc.stdout.unpipe(target.stdin);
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

async function playFilm(item) {
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=${FPS}`;
  const limit = CLIP_SECONDS ? ["-t", String(CLIP_SECONDS)] : [];
  const audio = (await hasAudio(item.file)) ? ["-map", "0:a:0"] : ["-map", "2:a"];
  return feed(
    [...limit, "-i", item.file, "-loop", "1", "-framerate", String(FPS), "-i", item.overlay, ...silence],
    `[0:v]${fit}[f];[f][1:v]overlay=0:0:shortest=1,format=yuv420p[v]`,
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
    const overlay = path.join(dir, "overlay.png");
    await Promise.all([renderCard(song, card), renderOverlay(song, overlay)]);
    log(`przygotowane: ${song.recipient} (${song.source ?? "test"})`);
    return { song, dir, file, card, overlay };
  } catch (error) {
    log("nie udało się przygotować piosenki:", error instanceof Error ? error.message : error);
    return null;
  }
}

// ── Heartbeat: tells the site what plays now; the admin's "skip" stops the current film. ──
let playing = null;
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
        const { skipRequestedAt } = await res.json();
        if (skipRequestedAt && playing && skipRequestedAt > playing.since && feeder) {
          log("pomijam piosenkę (panel admina)");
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
  await renderIdle(idle);
  startOutput();
  void heartbeatLoop();

  let played = 0;
  let next = prepare();
  while (!stopping) {
    const item = await next;
    if (stopping) break;
    if (!item) {
      playing = null;
      await playCard(idle, IDLE_SECONDS);
      next = prepare();
      continue;
    }
    played++;
    const last = MAX_SONGS > 0 && played >= MAX_SONGS;
    next = last ? Promise.resolve(null) : prepare(); // prepared while this one plays
    playing = item.song.orderId ? { orderId: item.song.orderId, since: new Date().toISOString() } : null;
    log(`gra: ${item.song.recipient} — ${item.song.title}`);
    await playCard(item.card, CARD_SECONDS);
    if (!stopping) await playFilm(item);
    await fs.rm(item.dir, { recursive: true, force: true });
    if (last) break;
  }
  await shutdown();
}

async function shutdown() {
  stopping = true;
  feeder?.kill("SIGTERM");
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
