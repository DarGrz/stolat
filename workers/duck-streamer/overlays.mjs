// The vertical (1080×1920) picture of "LIVE · Życie kaczki", drawn as SVG → PNG with sharp:
// the round StoLatCi.pl logo on top, the 16:9 film in the middle (FFmpeg puts it at VIDEO_Y),
// the threshold card under it, the subscriber count and the call to subscribe at the bottom.
// Colours of the logo: wine, gold, cream (same as scripts/live-kaczka/pion.ts).
import path from "node:path";
import sharp from "sharp";

export const W = 1080, H = 1920;
export const VIDEO_Y = 400, VIDEO_H = 608;

const WINE = "#66102a", GOLD = "#d8b06a", GOLD_LIGHT = "#ffe0a2", CREAM = "#fbf6ee", INK = "#2a0d16";
const FONT = "Helvetica Neue, Helvetica, DejaVu Sans, Arial, sans-serif";
const LOGO = path.join(path.dirname(new URL(import.meta.url).pathname), "logo.png");
const LOGO_SIZE = 330;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = (n) => Number(n).toLocaleString("pl-PL").replace(/\s/g, " ");
/** "1 subskrypcja", "3 subskrypcje", "5 subskrypcji". */
export const subsWord = (n) => {
  if (n === 1) return "subskrypcja";
  const t = n % 10, h = n % 100;
  return t >= 2 && t <= 4 && (h < 12 || h > 14) ? "subskrypcje" : "subskrypcji";
};
const cut = (s, max) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

let logoCache = null;
async function logo() {
  if (!logoCache) {
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${LOGO_SIZE}" height="${LOGO_SIZE}"><circle cx="${LOGO_SIZE / 2}" cy="${LOGO_SIZE / 2}" r="${LOGO_SIZE / 2 - 2}"/></svg>`);
    logoCache = await sharp(LOGO).resize(LOGO_SIZE, LOGO_SIZE).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  }
  return logoCache;
}

/**
 * The board for one moment of the stream.
 * view = { stages: [{ subs, nazwa }], shown: number (stage on screen), subscribers: number|null, event: string|null }
 */
export async function renderBoard(view, file) {
  const { stages, shown, subscribers } = view;
  const i = Math.max(0, stages.findIndex((s) => s.subs === shown));
  const rows = stages.slice(Math.max(0, i - 1), Math.max(0, i - 1) + 5);
  // The next goal counts from the threshold reached (a transition may still be on its way).
  const top = Math.max(shown, view.reached ?? 0);
  const next = stages.find((s) => s.subs > top);
  const cardY = VIDEO_Y + VIDEO_H + 40, cardH = 660, rowH = 80, listY = cardY + 310;

  // Progress to the next threshold.
  let progress = "";
  if (next && typeof subscribers === "number") {
    const from = stages.filter((s) => s.subs <= top).at(-1)?.subs ?? 0;
    const share = Math.max(0, Math.min(1, (subscribers - from) / (next.subs - from)));
    const bx = 110, bw = W - 220, by = cardY + 196;
    progress = `<rect x="${bx}" y="${by}" width="${bw}" height="26" rx="13" fill="#eadfd6"/>
      <rect x="${bx}" y="${by}" width="${Math.max(26, bw * share).toFixed(0)}" height="26" rx="13" fill="url(#gold)"/>
      <text x="${W / 2}" y="${by + 68}" text-anchor="middle" font-family="${FONT}" font-size="30" fill="#6b5a5e">Teraz: <tspan font-weight="800" fill="${WINE}">${num(subscribers)}</tspan> ${subsWord(subscribers)} · brakuje <tspan font-weight="800" fill="${WINE}">${num(Math.max(0, next.subs - subscribers))}</tspan></text>`;
  } else if (typeof subscribers === "number") {
    progress = `<text x="${W / 2}" y="${cardY + 230}" text-anchor="middle" font-family="${FONT}" font-size="32" fill="#6b5a5e">Teraz: <tspan font-weight="800" fill="${WINE}">${num(subscribers)}</tspan> ${subsWord(subscribers)}</text>`;
  }

  const list = rows.map((s, k) => {
    const y = listY + k * rowH;
    const done = s.subs <= shown, isNext = s === next;
    const bg = isNext ? `<rect x="84" y="${y - 50}" width="${W - 168}" height="${rowH - 8}" rx="22" fill="${GOLD}" fill-opacity="0.2" stroke="${GOLD}" stroke-width="3"/>` : "";
    const mark = done
      ? `<circle cx="132" cy="${y - 13}" r="22" fill="${GOLD}"/><path d="M121 ${y - 13} l8 8 l15 -16" stroke="${WINE}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<circle cx="132" cy="${y - 13}" r="20" fill="none" stroke="${isNext ? GOLD : "#c9bcbf"}" stroke-width="4"/>`;
    const color = done ? INK : isNext ? WINE : "#8a7a7e";
    return `${bg}${mark}
      <text x="180" y="${y}" font-family="${FONT}" font-size="36" font-weight="800" fill="${color}">${num(s.subs)}</text>
      <text x="350" y="${y}" font-family="${FONT}" font-size="33" font-weight="${isNext ? 700 : 500}" fill="${color}">${esc(cut(s.nazwa, 30))}</text>`;
  }).join("");

  // Under the film: the name of the event running now.
  const bannerY = VIDEO_Y + VIDEO_H - 70;
  const banner = view.event
    ? `<rect x="40" y="${bannerY}" width="${W - 80}" height="56" rx="28" fill="${WINE}" fill-opacity="0.86"/>
    <text x="${W / 2}" y="${bannerY + 38}" text-anchor="middle" font-family="${FONT}" font-size="30" font-weight="700" fill="#fff">${esc(cut(view.event, 50))}</text>`
    : "";

  // Bottom: the call to subscribe (thresholds are the only interaction; the chat is not read).
  const ctaY = cardY + cardH + 70;
  const chat = `<text x="${W / 2}" y="${ctaY}" text-anchor="middle" font-family="${FONT}" font-size="38" font-weight="800" fill="${GOLD_LIGHT}">Subskrybuj i odblokuj kolejny etap</text>
    <text x="${W / 2}" y="${ctaY + 50}" text-anchor="middle" font-family="${FONT}" font-size="30" fill="${CREAM}">Kamera w ogrodzie · na żywo 24/7</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a1430"/><stop offset="1" stop-color="#3a0712"/></linearGradient>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe5a8"/><stop offset="0.5" stop-color="#e6b86a"/><stop offset="1" stop-color="#b87a2b"/></linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <text x="410" y="140" font-family="${FONT}" font-size="66" font-weight="800" fill="#fff"><tspan fill="#ff4d5a">●</tspan> LIVE</text>
    <text x="410" y="222" font-family="${FONT}" font-size="66" font-weight="800" fill="#fff">Życie kaczki</text>
    <text x="412" y="284" font-family="${FONT}" font-size="30" fill="${GOLD_LIGHT}">Subskrybuj – każdy próg</text>
    <text x="412" y="324" font-family="${FONT}" font-size="30" fill="${GOLD_LIGHT}">zmienia historię</text>
    <rect x="0" y="${VIDEO_Y - 4}" width="${W}" height="${VIDEO_H + 8}" fill="url(#gold)"/>
    <rect x="48" y="${cardY}" width="${W - 96}" height="${cardH}" rx="40" fill="${CREAM}" stroke="url(#gold)" stroke-width="5"/>
    <text x="${W / 2}" y="${cardY + 78}" text-anchor="middle" font-family="${FONT}" font-size="44" font-weight="800" fill="${WINE}">Progi subskrypcji</text>
    <text x="${W / 2}" y="${cardY + 140}" text-anchor="middle" font-family="${FONT}" font-size="32" fill="#6b5a5e">Następny cel: <tspan font-weight="800" fill="${WINE}">${next ? num(next.subs) : "–"}</tspan>${next ? ` – ${esc(cut(next.nazwa.toLowerCase(), 32))}` : ""}</text>
    ${progress}
    ${list}
    ${chat}
  </svg>`;
  // The banner sits over the film, so it is a separate picture FFmpeg lays on top of the video.
  const bannerSvg = banner
    ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${banner}</svg>`)
    : null;
  await sharp(Buffer.from(svg)).composite([{ input: await logo(), left: 44, top: 34 }]).png().toFile(file.board);
  if (bannerSvg) await sharp(bannerSvg).png().toFile(file.banner);
  return { board: file.board, banner: bannerSvg ? file.banner : null };
}

/**
 * The horizontal picture's overlay (transparent, the size of the 16:9 frame): "● LIVE · Życie kaczki"
 * top left, the subscriber count and the next goal along the bottom, the event's name when one runs.
 */
export async function renderWide(view, file, w = 1280, h = 720) {
  const { stages, shown, subscribers } = view;
  const next = stages.find((s) => s.subs > Math.max(shown, view.reached ?? 0));
  const k = w / 1280;
  const px = (n) => (n * k).toFixed(1);
  const count = typeof subscribers === "number" ? `${num(subscribers)} ${subsWord(subscribers)}` : "";
  const goal = next ? `Następny cel: ${num(next.subs)} – ${cut(next.nazwa.toLowerCase(), 34)}` : "";
  const bottom = [count, goal].filter(Boolean).join("  ·  ");
  const event = view.event
    ? `<rect x="${px(w / k / 2 - 260)}" y="${px(24)}" width="${px(520)}" height="${px(48)}" rx="${px(24)}" fill="${WINE}" fill-opacity="0.85"/>
       <text x="${w / 2}" y="${px(56)}" text-anchor="middle" font-family="${FONT}" font-size="${px(24)}" font-weight="700" fill="#fff">${esc(cut(view.event, 40))}</text>`
    : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a0712" stop-opacity="0.85"/></linearGradient></defs>
    <rect x="${px(20)}" y="${px(20)}" width="${px(300)}" height="${px(52)}" rx="${px(26)}" fill="${WINE}" fill-opacity="0.88"/>
    <text x="${px(42)}" y="${px(55)}" font-family="${FONT}" font-size="${px(26)}" font-weight="800" fill="#fff"><tspan fill="#ff4d5a">●</tspan> LIVE · Życie kaczki</text>
    ${event}
    <rect x="0" y="${h - Number(px(96))}" width="${w}" height="${px(96)}" fill="url(#fade)"/>
    <text x="${px(28)}" y="${h - Number(px(46))}" font-family="${FONT}" font-size="${px(26)}" font-weight="700" fill="${GOLD_LIGHT}">${esc(bottom)}</text>
    <text x="${px(28)}" y="${h - Number(px(16))}" font-family="${FONT}" font-size="${px(20)}" fill="${CREAM}">Subskrybuj – każdy próg zmienia historię</text>
  </svg>`;
  await sharp(Buffer.from(svg)).png().toFile(file);
  return file;
}
