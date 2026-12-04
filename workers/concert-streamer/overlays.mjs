// Pictures of the "Koncert życzeń" stream, drawn as SVG and turned into PNG with sharp
// (the FFmpeg we deploy may lack drawtext): the card before each song, the film overlay
// and the card shown when there is nothing to play. All 1280x720.
import sharp from "sharp";

export const W = 1280;
export const H = 720;
/** The vertical (9:16) stream: a header, the whole 16:9 picture, then our ad below it. */
export const VW = 720;
export const VH = 1280;
export const VFILM_H = 406;
export const VFILM_Y = 170;

const WINE = "#7d1430";
const WINE_DARK = "#3a0614";
const GOLD = "#e8c98b";
const GOLD_DEEP = "#d8b06a";
const CREAM = "#fff6e6";
const SERIF = "DejaVu Serif, Georgia, serif";
const SANS = "DejaVu Sans, Arial, sans-serif";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cut = (s, max) => (s && s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s ?? "");
/** Rough text width for sizing pills (DejaVu is wide). */
const textWidth = (s, size, bold = false) => s.length * size * (bold ? 0.62 : 0.56);

const background = `
  <defs>
    <radialGradient id="bg" cx="50%" cy="42%" r="75%">
      <stop offset="0%" stop-color="${WINE}"/>
      <stop offset="100%" stop-color="${WINE_DARK}"/>
    </radialGradient>
    <radialGradient id="glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${GOLD}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="${GOLD}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="180" cy="150" r="160" fill="url(#glow)"/>
  <circle cx="1120" cy="560" r="200" fill="url(#glow)"/>
  <circle cx="1040" cy="120" r="90" fill="url(#glow)"/>
  <rect x="28" y="28" width="${W - 56}" height="${H - 56}" rx="26" fill="none" stroke="${GOLD_DEEP}" stroke-width="3"/>
  <rect x="38" y="38" width="${W - 76}" height="${H - 76}" rx="20" fill="none" stroke="${GOLD}" stroke-opacity="0.45" stroke-width="1.5"/>
  <text x="${W / 2}" y="92" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="700" letter-spacing="6" fill="${GOLD}">KONCERT ŻYCZEŃ · STOLATCI.PL</text>`;

function ctaPill(y, text) {
  const size = 26;
  const w = textWidth(text, size, true) + 70;
  return `
  <rect x="${(W - w) / 2}" y="${y - 40}" width="${w}" height="58" rx="29" fill="${GOLD_DEEP}"/>
  <text x="${W / 2}" y="${y - 2}" text-anchor="middle" font-family="${SANS}" font-size="${size}" font-weight="700" fill="${WINE_DARK}">${esc(text)}</text>`;
}

const png = (svg, out) => sharp(Buffer.from(svg)).png().toFile(out);

/** 5 s card before a song: "Za chwilę zagramy / Dla Zosi / z okazji urodzin · od … / „tytuł”". */
export function renderCard(label, out) {
  const recipient = cut(label.recipient, 26);
  const big = recipient.length > 18 ? 72 : 92;
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${background}
  <text x="${W / 2}" y="200" text-anchor="middle" font-family="${SERIF}" font-size="44" font-style="italic" fill="${GOLD}">Za chwilę zagramy</text>
  <text x="${W / 2}" y="${200 + 30 + big}" text-anchor="middle" font-family="${SERIF}" font-size="${big}" font-weight="700" fill="${CREAM}">${esc(recipient)}</text>
  <text x="${W / 2}" y="${200 + 90 + big}" text-anchor="middle" font-family="${SANS}" font-size="30" fill="${CREAM}" fill-opacity="0.9">${esc(cut(label.details, 60))}</text>
  ${label.title ? `<text x="${W / 2}" y="${200 + 150 + big}" text-anchor="middle" font-family="${SERIF}" font-size="34" font-style="italic" fill="${GOLD}">„${esc(cut(label.title, 48))}”</text>` : ""}
  ${ctaPill(630, "Zamów swoją piosenkę na stolatci.pl")}
</svg>`;
  return png(svg, out);
}

/** Card for when nothing can be played (empty library or the site unreachable). */
export function renderIdle(out) {
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${background}
  <text x="${W / 2}" y="270" text-anchor="middle" font-family="${SERIF}" font-size="44" font-style="italic" fill="${GOLD}">Za chwilę kolejne piosenki</text>
  <text x="${W / 2}" y="380" text-anchor="middle" font-family="${SERIF}" font-size="84" font-weight="700" fill="${CREAM}">Koncert Życzeń</text>
  <text x="${W / 2}" y="450" text-anchor="middle" font-family="${SANS}" font-size="30" fill="${CREAM}" fill-opacity="0.9">Zamów piosenkę dla bliskiej osoby — zagra tutaj za kilka minut</text>
  ${ctaPill(630, "stolatci.pl")}
</svg>`;
  return png(svg, out);
}

/** Card while the admin paused the concert. */
export function renderPause(out) {
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${background}
  <text x="${W / 2}" y="270" text-anchor="middle" font-family="${SERIF}" font-size="44" font-style="italic" fill="${GOLD}">Krótka przerwa</text>
  <text x="${W / 2}" y="380" text-anchor="middle" font-family="${SERIF}" font-size="84" font-weight="700" fill="${CREAM}">Koncert Życzeń</text>
  <text x="${W / 2}" y="450" text-anchor="middle" font-family="${SANS}" font-size="30" fill="${CREAM}" fill-opacity="0.9">Zaraz wracamy z kolejnymi piosenkami</text>
  ${ctaPill(630, "Zamów piosenkę na stolatci.pl")}
</svg>`;
  return png(svg, out);
}

/** "NASTĘPNA · Dla Wiktora · za 3 min" in the bottom right corner of the film. */
function nextBar(next) {
  if (!next) return "";
  const line = `${cut(next.recipient, 30)} · ${next.when}`;
  const w = Math.max(textWidth(line, 22, true), 200) + 56;
  const x = W - 24 - w;
  return `
  <rect x="${x}" y="${H - 104}" width="${w}" height="76" rx="14" fill="${WINE_DARK}" fill-opacity="0.86"/>
  <rect x="${x + w - 8}" y="${H - 104}" width="8" height="76" rx="4" fill="${GOLD_DEEP}"/>
  <text x="${x + 24}" y="${H - 76}" font-family="${SANS}" font-size="14" font-weight="700" letter-spacing="3" fill="${GOLD}">NASTĘPNA PIOSENKA</text>
  <text x="${x + 24}" y="${H - 44}" font-family="${SANS}" font-size="22" font-weight="700" fill="${CREAM}">${esc(line)}</text>`;
}

/**
 * Transparent overlay on the film: live badge, call to order, a "Teraz gra" lower third and,
 * with `next` ({ recipient, when }), the next song in the bottom right corner.
 */
export function renderOverlay(label, out, next = null) {
  const badge = "NA ŻYWO · Koncert Życzeń StoLatCi.pl";
  const badgeW = textWidth(badge, 19, true) + 60;
  const cta = "Zamów piosenkę na stolatci.pl — zagra tutaj za kilka minut";
  const ctaW = textWidth(cta, 17, true) + 40;
  const recipient = cut(label.recipient, 34);
  const details = cut(label.details, 58);
  const panelW = Math.max(textWidth(recipient, 30, true), textWidth(details, 18), 260) + 60;
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect x="24" y="22" width="${badgeW}" height="40" rx="20" fill="${WINE_DARK}" fill-opacity="0.82"/>
  <circle cx="46" cy="42" r="7" fill="#ff3b3b"/>
  <text x="62" y="49" font-family="${SANS}" font-size="19" font-weight="700" fill="${CREAM}">${esc(badge)}</text>
  <rect x="${W - 24 - ctaW}" y="22" width="${ctaW}" height="40" rx="20" fill="${GOLD_DEEP}" fill-opacity="0.95"/>
  <text x="${W - 24 - ctaW / 2}" y="48" text-anchor="middle" font-family="${SANS}" font-size="17" font-weight="700" fill="${WINE_DARK}">${esc(cta)}</text>
  <rect x="24" y="${H - 132}" width="${panelW}" height="104" rx="14" fill="${WINE_DARK}" fill-opacity="0.86"/>
  <rect x="24" y="${H - 132}" width="8" height="104" rx="4" fill="${GOLD_DEEP}"/>
  <text x="50" y="${H - 102}" font-family="${SANS}" font-size="15" font-weight="700" letter-spacing="3" fill="${GOLD}">TERAZ GRA</text>
  <text x="50" y="${H - 68}" font-family="${SERIF}" font-size="30" font-weight="700" fill="${CREAM}">${esc(recipient)}</text>
  ${details ? `<text x="50" y="${H - 40}" font-family="${SANS}" font-size="18" fill="${CREAM}" fill-opacity="0.85">${esc(details)}</text>` : ""}
  ${nextBar(next)}
</svg>`;
  return png(svg, out);
}

/**
 * The vertical stream's picture behind the film (opaque): "NA ŻYWO · Koncert Życzeń" on top,
 * the film's place, and the ad below. YouTube puts its own buttons along the bottom and the
 * right edge on phones, so the ad stays in the middle.
 */
export function renderVerticalFrame(out, price = "29,99 zł") {
  const filmEnd = VFILM_Y + VFILM_H;
  const y = filmEnd + 60;
  const perks = ["Piosenka z wokalem", "Teledysk wideo", "Piękna dedykacja"];
  const svg = `<svg width="${VW}" height="${VH}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <radialGradient id="vbg" cx="50%" cy="65%" r="80%">
      <stop offset="0%" stop-color="${WINE}"/>
      <stop offset="100%" stop-color="${WINE_DARK}"/>
    </radialGradient>
  </defs>
  <rect width="${VW}" height="${VH}" fill="url(#vbg)"/>
  <rect x="${VW / 2 - 130}" y="44" width="260" height="50" rx="25" fill="${WINE_DARK}" stroke="${GOLD_DEEP}" stroke-width="2"/>
  <circle cx="${VW / 2 - 94}" cy="69" r="9" fill="#ff3b3b"/>
  <text x="${VW / 2 + 14}" y="78" text-anchor="middle" font-family="${SANS}" font-size="23" font-weight="700" letter-spacing="3" fill="${CREAM}">NA ŻYWO</text>
  <text x="${VW / 2}" y="142" text-anchor="middle" font-family="${SERIF}" font-size="34" font-weight="700" fill="${GOLD}">Koncert Życzeń StoLatCi.pl</text>
  <rect x="0" y="${VFILM_Y - 4}" width="${VW}" height="4" fill="${GOLD_DEEP}"/>
  <rect x="0" y="${filmEnd}" width="${VW}" height="4" fill="${GOLD_DEEP}"/>
  <text x="${VW / 2}" y="${y + 40}" text-anchor="middle" font-family="${SERIF}" font-size="46" font-weight="700" fill="${CREAM}">Zamów piosenkę</text>
  <text x="${VW / 2}" y="${y + 98}" text-anchor="middle" font-family="${SERIF}" font-size="46" font-weight="700" fill="${CREAM}">z teledyskiem</text>
  <text x="${VW / 2}" y="${y + 148}" text-anchor="middle" font-family="${SERIF}" font-size="32" font-style="italic" fill="${GOLD}">dla bliskiej osoby</text>
  ${perks.map((p, i) => `<text x="${VW / 2}" y="${y + 210 + i * 40}" text-anchor="middle" font-family="${SANS}" font-size="25" fill="${CREAM}" fill-opacity="0.92">✓ ${esc(p)}</text>`).join("")}
  <rect x="${VW / 2 - 200}" y="${y + 340}" width="400" height="76" rx="38" fill="${GOLD_DEEP}"/>
  <text x="${VW / 2}" y="${y + 390}" text-anchor="middle" font-family="${SANS}" font-size="32" font-weight="700" fill="${WINE_DARK}">stolatci.pl · ${esc(price)}</text>
  <text x="${VW / 2}" y="${y + 460}" text-anchor="middle" font-family="${SANS}" font-size="24" fill="${CREAM}" fill-opacity="0.9">Twój film zagra tutaj za kilka minut</text>
</svg>`;
  return png(svg, out);
}
