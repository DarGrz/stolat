import type { OrderRecord } from "@/types/order";

/** "Święta", "Mikołajki", "Boże Narodzenie", "Wigilia", "Gwiazdka" typed or picked as the occasion. */
const CHRISTMAS_OCCASION = /święt|swiet|mikołajk|mikolajk|boże narodzenie|boze narodzenie|wigili|gwiazdk/i;

/**
 * A Christmas song (sleigh bells, choir, festive arrangement) only when the occasion is Christmas
 * (the "Święta" or "Mikołaj" tile, or typed). A Christmas tree, Santa or the Three Kings picked
 * for another occasion only change the card: the song keeps that occasion's style.
 */
export function isChristmasSong(order: Pick<OrderRecord, "occasionType" | "customOccasion"> & Partial<Pick<OrderRecord, "motif">>): boolean {
  if (order.occasionType !== "custom") return false;
  return !!order.customOccasion && CHRISTMAS_OCCASION.test(order.customOccasion);
}

/** The genre of a Christmas song (replaces the usual pop genre and groove). */
export const CHRISTMAS_GENRE = "Festive, upbeat Polish Christmas pop song, around 115 BPM, jingling sleigh bells and glockenspiel from the very first second, warm brass and festive strings, a joyful choir of backing vocals in the chorus, instantly catchy sing-along Christmas chorus hook, cosy winter holiday atmosphere, modern radio-ready production, memorable melody, natural Polish pronunciation, immediate vocal chorus opening, no long instrumental introduction, no spoken introduction.";

/** Extra lyrics hint for a Christmas song. */
export const CHRISTMAS_LYRICS = "To piosenka świąteczna: wpleć ciepłe życzenia bożonarodzeniowe i świąteczne obrazy (choinka, opłatek, śnieg, prezenty, rodzinny stół), bez sugerowania urodzin ani imienin.";

/** Extra lyrics hint when Santa sings. */
export const SANTA_LYRICS = "Piosenkę śpiewa Święty Mikołaj, który przynosi te życzenia od nadawcy: może raz się przedstawić lub zawołać „Ho, ho, ho!”, ale refren to życzenia dla solenizanta.";
