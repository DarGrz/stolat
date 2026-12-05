import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import { dayLabel, knowQuestion, type NamedayGender } from "@/lib/namedays";

/**
 * The 9:16 "Dziś imieniny" card (1080x1920): a generated background (no text on it) with our
 * text drawn on top. Text is drawn by resvg with the bundled Montserrat, so the card looks the
 * same on the server (Linux) as on a Mac. All text sits in the centre 4:5 (1080x1350 from y 285),
 * the part the Facebook feed shows of a tall picture, so the post is never cut.
 */
export const CARD_W = 1080;
export const CARD_H = 1920;
/** The centre 4:5 window of the card (what the Facebook feed shows). */
export const FEED_TOP = (CARD_H - 1350) / 2;
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const FONTS = ["ExtraBold", "Bold", "SemiBold", "Medium"].map((w) => path.join(FONT_DIR, `Montserrat-${w}.ttf`));
const F = "Montserrat";

const THEMES: Record<NamedayGender, { main: string; accent: string; ink: string; button: [string, string] }> = {
  male: { main: "#0f2a5c", accent: "#2459b8", ink: "#22324f", button: ["#1f4a9c", "#0d2353"] },
  female: { main: "#6a0d25", accent: "#b3264c", ink: "#4a2530", button: ["#8e1634", "#5a0a1f"] },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The background model gives 2:3 (1024x1536): scaled to cover 9:16, the sides cropped (the
 *  templates keep the outer edges free). */
export async function composeBackground(image: Buffer): Promise<Buffer> {
  return sharp(image).resize(CARD_W, CARD_H, { fit: "cover", position: "centre" }).png().toBuffer();
}

/** Is the picture dark where the text goes (left side, from the logo to the button)? */
export async function isDarkBackground(background: Buffer): Promise<boolean> {
  const { channels } = await sharp(background).resize(CARD_W, CARD_H).extract({ left: 0, top: 380, width: 760, height: 1140 }).stats();
  const [r, g, b] = channels.map((c) => c.mean);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

/** Light text and a gold button on dark pictures. */
const DARK_THEME = { main: "#fffaf2", accent: "#f4cf86", ink: "#fff1e3", button: ["#f8dc9a", "#d6a04a"] as [string, string] };

/** A soft veil behind the text (light under dark text, dark under light text), so it reads over a busy picture. */
function veilSvg(dark: boolean): string {
  const [c, o] = dark ? ["#160806", 0.55] : ["#fffaf2", 0.78];
  return `<svg width="${CARD_W}" height="${CARD_H}" xmlns="http://www.w3.org/2000/svg"><defs><radialGradient id="v" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="0.65" stop-color="${c}" stop-opacity="${(o * 0.7).toFixed(2)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><ellipse cx="400" cy="900" rx="700" ry="500" fill="url(#v)"/><ellipse cx="230" cy="405" rx="330" ry="110" fill="url(#v)"/><ellipse cx="330" cy="1430" rx="420" ry="170" fill="url(#v)"/></svg>`;
}

/** The text layer: logo, "DZIŚ IMIENINY · 4 GRUDNIA", the name, "Znasz…?", a line and the button. */
export function cardTextSvg(name: string, gender: NamedayGender, dayKey: string, dark = false): string {
  const t = dark ? DARK_THEME : THEMES[gender];
  const X = 84;
  const big = Math.min(230, Math.floor(880 / (name.length * 0.66)));
  const tag = `DZIŚ IMIENINY · ${dayLabel(dayKey).toUpperCase()}`;
  const tagW = tag.length * 20 + 64;
  const y0 = 510;
  const base = y0 + 80 + big * 0.9;
  const pron = gender === "male" ? "mu" : "jej";
  const forWhom = gender === "male" ? "niego" : "niej";
  return `<svg width="${CARD_W}" height="${CARD_H}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="btn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.button[0]}"/><stop offset="1" stop-color="${t.button[1]}"/></linearGradient>
  <filter id="sh" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="${dark ? "#000000" : t.main}" flood-opacity="${dark ? 0.3 : 0.28}"/></filter>
</defs>
<text x="${X}" y="420" font-family="${F}" font-size="46" font-weight="800" fill="${t.main}">StoLatCi<tspan fill="${t.accent}">.pl</tspan></text>
<rect x="${X}" y="${y0}" width="${tagW}" height="64" rx="32" fill="${dark ? "#1a0c08" : "#ffffff"}" fill-opacity="${dark ? 0.45 : 0.72}" stroke="${t.accent}" stroke-opacity="0.25" stroke-width="2"/>
<text x="${X + 32}" y="${y0 + 43}" font-family="${F}" font-size="29" font-weight="700" letter-spacing="3" fill="${t.accent}">${esc(tag)}</text>
<text x="${X - 6}" y="${base}" font-family="${F}" font-size="${big}" font-weight="800" letter-spacing="-4" fill="${t.main}">${esc(name)}</text>
<text x="${X}" y="${base + 110}" font-family="${F}" font-size="${name.length > 10 ? 50 : 58}" font-weight="700" fill="${t.accent}">${esc(knowQuestion(name, gender))}</text>
<text x="${X}" y="${base + 200}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">Złóż ${pron} życzenia i wyślij</text>
<text x="${X}" y="${base + 256}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">muzyczny upominek: piosenkę</text>
<text x="${X}" y="${base + 312}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">z teledyskiem dla ${forWhom}.</text>
<g filter="url(#sh)">
  <rect x="${X}" y="1340" width="560" height="116" rx="58" fill="url(#btn)"/>
  <text x="${X + 280}" y="1414" text-anchor="middle" font-family="${F}" font-size="42" font-weight="800" fill="${dark ? "#4a1020" : "#fff4ea"}">Zamów piosenkę →</text>
</g>
<text x="${X + 20}" y="1516" font-family="${F}" font-size="31" font-weight="600" fill="${t.ink}" fill-opacity="0.75">piosenka + teledysk · stolatci.pl</text>
</svg>`;
}

/** The finished card as PNG. `background` is the composed 1080x1920 picture; the text turns light on a dark one. */
export async function renderNamedayCard(background: Buffer, name: string, gender: NamedayGender, dayKey: string): Promise<Buffer> {
  const dark = await isDarkBackground(background);
  const text = new Resvg(cardTextSvg(name, gender, dayKey, dark), {
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: F },
    fitTo: { mode: "original" },
  }).render().asPng();
  return sharp(background).resize(CARD_W, CARD_H)
    .composite([{ input: Buffer.from(veilSvg(dark)) }, { input: Buffer.from(text) }]).png().toBuffer();
}
