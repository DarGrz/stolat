import type { SongMood } from "@/types/order";

/**
 * The song's mood when the customer does not choose it (the form has no style step from 2026-12-11):
 * picked from the occasion. A couple's day and an apology get a ballad, a wedding or another big
 * family celebration a festive song, everything else (birthdays, name days, Christmas) the cheerful one.
 * Later to be tuned by what sells.
 */
export function autoSongMood(occasion: string | undefined): SongMood {
  const o = (occasion ?? "").toLocaleLowerCase("pl");
  if (/przeprosin|rocznic|walentyn|zaręczyn|zareczyn|kocham/.test(o)) return "wzruszajaca";
  if (/ślub|slub|wesel|komuni|chrzest|chrzcin|jubileusz|emerytur|matur|obron|dyplom/.test(o)) return "uroczysta";
  return "wesola";
}
