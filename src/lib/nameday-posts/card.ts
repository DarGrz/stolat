import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import sharp from "sharp";
import { dayLabel, knowQuestion, type NamedayGender } from "@/lib/namedays";
import { formatPricePln } from "@/lib/config";

/**
 * The 9:16 "Dziś imieniny" card (1080x1920): a generated background (no text on it) with our
 * text drawn on top. Text is drawn by resvg with the bundled Montserrat, so the card looks the
 * same on the server (Linux) as on a Mac.
 */
export const CARD_W = 1080;
export const CARD_H = 1920;
const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
const FONTS = ["ExtraBold", "Bold", "SemiBold", "Medium"].map((w) => path.join(FONT_DIR, `Montserrat-${w}.ttf`));
const F = "Montserrat";

const THEMES: Record<NamedayGender, { main: string; accent: string; ink: string; button: [string, string] }> = {
  male: { main: "#0f2a5c", accent: "#2459b8", ink: "#22324f", button: ["#1f4a9c", "#0d2353"] },
  female: { main: "#6a0d25", accent: "#b3264c", ink: "#4a2530", button: ["#8e1634", "#5a0a1f"] },
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The background model gives 2:3 (1024x1536): it is fitted to the width at the bottom, and the
 *  space above is filled with a soft wash of its top edge's colours, blended in. */
export async function composeBackground(image: Buffer): Promise<Buffer> {
  const fitted = await sharp(image).resize(CARD_W).png().toBuffer();
  const { height = CARD_H } = await sharp(fitted).metadata();
  if (height >= CARD_H) return sharp(fitted).resize(CARD_W, CARD_H, { fit: "cover", position: "bottom" }).png().toBuffer();
  const top = CARD_H - height;
  // The top edge squeezed to a few colours and spread out again: a smooth wash with no streaks.
  const strip = await sharp(fitted).extract({ left: 0, top: 0, width: CARD_W, height: 24 }).resize(4, 1, { fit: "fill" }).toBuffer();
  const fill = await sharp(strip).resize(CARD_W, CARD_H, { fit: "fill", kernel: "cubic" }).blur(80).png().toBuffer();
  const mask = Buffer.from(`<svg width="${CARD_W}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.2" stop-color="#fff" stop-opacity="1"/></linearGradient></defs><rect width="${CARD_W}" height="${height}" fill="url(#m)"/></svg>`);
  const faded = await sharp(fitted).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  return sharp(fill).composite([{ input: faded, top, left: 0 }]).png().toBuffer();
}

/** The text layer: logo, "DZIŚ IMIENINY · 4 GRUDNIA", the name, "Znasz…?", a line and the button. */
export function cardTextSvg(name: string, gender: NamedayGender, dayKey: string): string {
  const t = THEMES[gender];
  const X = 84;
  const big = Math.min(230, Math.floor(880 / (name.length * 0.66)));
  const tag = `DZIŚ IMIENINY · ${dayLabel(dayKey).toUpperCase()}`;
  const tagW = tag.length * 20 + 64;
  const y0 = 760;
  const base = y0 + 80 + big * 0.9;
  const pron = gender === "male" ? "mu" : "jej";
  const forWhom = gender === "male" ? "niego" : "niej";
  return `<svg width="${CARD_W}" height="${CARD_H}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <linearGradient id="btn" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.button[0]}"/><stop offset="1" stop-color="${t.button[1]}"/></linearGradient>
  <filter id="sh" x="-10%" y="-30%" width="120%" height="160%"><feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="${t.main}" flood-opacity="0.28"/></filter>
</defs>
<text x="${X}" y="150" font-family="${F}" font-size="46" font-weight="800" fill="${t.main}">StoLatCi<tspan fill="${t.accent}">.pl</tspan></text>
<rect x="${X}" y="${y0}" width="${tagW}" height="64" rx="32" fill="#ffffff" fill-opacity="0.72" stroke="${t.accent}" stroke-opacity="0.25" stroke-width="2"/>
<text x="${X + 32}" y="${y0 + 43}" font-family="${F}" font-size="29" font-weight="700" letter-spacing="3" fill="${t.accent}">${esc(tag)}</text>
<text x="${X - 6}" y="${base}" font-family="${F}" font-size="${big}" font-weight="800" letter-spacing="-4" fill="${t.main}">${esc(name)}</text>
<text x="${X}" y="${base + 110}" font-family="${F}" font-size="${name.length > 10 ? 50 : 58}" font-weight="700" fill="${t.accent}">${esc(knowQuestion(name, gender))}</text>
<text x="${X}" y="${base + 200}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">Złóż ${pron} życzenia i wyślij</text>
<text x="${X}" y="${base + 256}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">muzyczny upominek: piosenkę</text>
<text x="${X}" y="${base + 312}" font-family="${F}" font-size="40" font-weight="500" fill="${t.ink}">z teledyskiem dla ${forWhom}.</text>
<g filter="url(#sh)">
  <rect x="440" y="1560" width="560" height="116" rx="58" fill="url(#btn)"/>
  <text x="720" y="1634" text-anchor="middle" font-family="${F}" font-size="42" font-weight="800" fill="#fff4ea">Zamów piosenkę →</text>
</g>
<text x="1000" y="1736" text-anchor="end" font-family="${F}" font-size="31" font-weight="600" fill="${t.ink}" fill-opacity="0.75">piosenka + teledysk · ${formatPricePln().replace("\u00a0", " ")}</text>
</svg>`;
}

/** The finished card as PNG. `background` is the composed 1080x1920 picture. */
export async function renderNamedayCard(background: Buffer, name: string, gender: NamedayGender, dayKey: string): Promise<Buffer> {
  const text = new Resvg(cardTextSvg(name, gender, dayKey), {
    font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: F },
    fitTo: { mode: "original" },
  }).render().asPng();
  return sharp(background).resize(CARD_W, CARD_H).composite([{ input: Buffer.from(text) }]).png().toBuffer();
}
