import { CHRISTMAS_MOTIFS, type OrderRecord } from "@/types/order";

/** "Święta", "Boże Narodzenie", "Wigilia", "Gwiazdka" typed or picked as the occasion. */
const CHRISTMAS_OCCASION = /święt|swiet|boże narodzenie|boze narodzenie|wigili|gwiazdk/i;

/**
 * A Christmas song (sleigh bells, choir, festive arrangement): the occasion is Christmas, or a
 * Christmas motif (tree, Santa, the Three Kings) was picked for any occasion but a birthday or
 * a name day, which keep their usual song.
 */
export function isChristmasSong(order: Pick<OrderRecord, "occasionType" | "customOccasion" | "motif">): boolean {
  if (order.occasionType === "urodziny" || order.occasionType === "imieniny") return false;
  if (order.customOccasion && CHRISTMAS_OCCASION.test(order.customOccasion)) return true;
  return (CHRISTMAS_MOTIFS as readonly string[]).includes(order.motif?.kind ?? "");
}

/** The genre of a Christmas song (replaces the usual pop genre and groove). */
export const CHRISTMAS_GENRE = "Festive, upbeat Polish Christmas pop song, around 115 BPM, jingling sleigh bells and glockenspiel from the very first second, warm brass and festive strings, a joyful choir of backing vocals in the chorus, instantly catchy sing-along Christmas chorus hook, cosy winter holiday atmosphere, modern radio-ready production, memorable melody, natural Polish pronunciation, immediate vocal chorus opening, no long instrumental introduction, no spoken introduction.";

/** Extra lyrics hint for a Christmas song. */
export const CHRISTMAS_LYRICS = "To piosenka świąteczna: wpleć ciepłe życzenia bożonarodzeniowe i świąteczne obrazy (choinka, opłatek, śnieg, prezenty, rodzinny stół), bez sugerowania urodzin ani imienin.";

/** Extra lyrics hint when Santa sings. */
export const SANTA_LYRICS = "Piosenkę śpiewa Święty Mikołaj, który przynosi te życzenia od nadawcy: może raz się przedstawić lub zawołać „Ho, ho, ho!”, ale refren to życzenia dla solenizanta.";
