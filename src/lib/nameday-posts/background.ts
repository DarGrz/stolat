import { getOpenAI } from "@/services/openai/openai-service";
import type { NamedayGender } from "@/lib/namedays";

/**
 * Backgrounds of the name-day cards: one per gender per day (blue for men, pink for women),
 * made by the OpenAI image model with the season, the day's weather in Poland and any holiday
 * worked in. The picture carries no text: the card draws it (card.ts).
 */

export interface DayWeather { code: number; tempMax: number; snowCm: number; rainMm: number }

/** Today's weather in Warsaw (Open-Meteo, no key). Null when it cannot be read: the season alone then sets the mood. */
export async function warsawWeather(): Promise<DayWeather | null> {
  try {
    const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=52.23&longitude=21.01&daily=weather_code,temperature_2m_max,snowfall_sum,precipitation_sum&timezone=Europe%2FWarsaw&forecast_days=1", { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const d = (await res.json()).daily;
    return { code: d.weather_code[0], tempMax: d.temperature_2m_max[0], snowCm: d.snowfall_sum[0], rainMm: d.precipitation_sum[0] };
  } catch {
    return null;
  }
}

/** Easter Sunday (Gregorian), as "MM-DD". */
export function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** A holiday touch for the day, or null. */
export function holidayMood(dayKey: string, year: number): string | null {
  const e = easter(year);
  const shift = (key: string, days: number) => {
    const d = new Date(Date.UTC(year, Number(key.slice(0, 2)) - 1, Number(key.slice(3)) + days));
    return `${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  };
  if ([shift(e, -1), e, shift(e, 1)].includes(dayKey)) return "Easter: a few pastel painted eggs and spring flowers (tulips, pussy willow).";
  if (dayKey >= "12-20" && dayKey <= "12-26") return "Christmas: a few elegant Christmas baubles, fir twigs and warm fairy lights.";
  if (dayKey === "12-31" || dayKey === "01-01") return "New Year: subtle golden sparkles and a few small fireworks bursts far in the background.";
  if (dayKey === "02-14") return "Valentine's Day: a few soft glossy 3D hearts.";
  if (dayKey === "03-08") return "Women's Day: a few fresh tulips.";
  if (dayKey === "05-26") return "Mother's Day: a few delicate spring flowers.";
  if (dayKey === "06-23") return "Father's Day: a calm, warm summer touch.";
  if (dayKey === "01-21" || dayKey === "01-22") return "Grandparents' Day: a warm, cosy home touch.";
  return null;
}

/** Season of the day (Northern Europe, by month). */
export function seasonMood(dayKey: string): string {
  const m = Number(dayKey.slice(0, 2));
  if (m === 12 || m <= 2) return "Winter: a cosy, frosty mood with soft fairy-light bokeh.";
  if (m <= 5) return "Spring: fresh, blooming, with a few delicate spring blossoms.";
  if (m <= 8) return "Summer: sunny, warm and joyful, soft golden sunlight.";
  return "Autumn: warm, cosy, with a few golden autumn leaves.";
}

/** The day's weather as a gentle visual hint. */
export function weatherMood(w: DayWeather | null): string {
  if (!w) return "";
  if (w.snowCm > 0 || [71, 73, 75, 77, 85, 86].includes(w.code)) return "Today it snows: gentle falling snowflakes.";
  if (w.rainMm > 0.1 || (w.code >= 51 && w.code <= 67) || (w.code >= 80 && w.code <= 82)) return "Today is rainy and grey outside: make it extra warm and cosy, a soft warm glow.";
  if (w.code <= 1 && w.tempMax >= 22) return "Today is hot and sunny: bright sunlight and a light summery feel.";
  if (w.code <= 1) return w.tempMax <= 2 ? "Today is clear and frosty: crisp sparkling frost." : "Today is sunny: bright, fresh daylight.";
  return "";
}

const PALETTES: Record<NamedayGender, string> = {
  male: "Light background: soft icy sky-blue fading to pale powder blue and a hint of cool white, smooth studio gradient. The 3D music note is glossy deep navy blue with soft gold highlights; the gift box is glossy navy blue with a cream satin ribbon bow.",
  female: "Light background: soft warm cream-white fading to delicate blush pink and a hint of peach, smooth studio gradient. The 3D music note is glossy deep wine-red with soft gold highlights; the gift box is glossy wine-red with a cream satin ribbon bow.",
};

export function backgroundPrompt(gender: NamedayGender, mood: string): string {
  return `Vertical social-media ad BACKGROUND, bright, airy and modern, premium 3D render in the style of a contemporary Apple / Spotify campaign.
${PALETTES[gender]}
Upper right corner: the floating 3D music note (beamed eighth notes) with a soft shadow. Lower left corner: the 3D gift box, partly cropped by the edge. A few tiny floating gold confetti dots.
${mood}
The top 15% of the image is a plain, calm gradient. The whole left and middle of the image, from 25% to 80% of the height, is calm, clean and EMPTY for large text. Minimal, lots of negative space.
ABSOLUTELY NO text, NO letters, NO numbers, NO logos, NO people, NO faces, NO hands, NO frames.`;
}

const MODELS = [process.env.NAMEDAY_IMAGE_MODEL, "gpt-image-2.6-sunburst", "gpt-image-2"].filter(Boolean) as string[];

/** One background (PNG, 1024x1536). Tries the configured model, then the standard one. */
export async function generateBackground(prompt: string): Promise<Buffer> {
  const client = getOpenAI();
  if (!client) throw new Error("Brak klucza OpenAI (OPENAI_API_KEY lub CHAT_GPT_API_KEY).");
  let last: unknown;
  for (const model of [...new Set(MODELS)]) {
    try {
      const res = await client.images.generate({ model, prompt, size: "1024x1536", quality: "high", n: 1 });
      const b64 = res.data?.[0]?.b64_json;
      if (!b64) throw new Error("Model nie zwrócił obrazu.");
      return Buffer.from(b64, "base64");
    } catch (error) {
      last = error;
      if (!/does not exist|not found|invalid_value/i.test(String(error))) break;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}
