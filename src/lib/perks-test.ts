import { createHash } from "node:crypto";

/**
 * A/B test of the three perks on the order page before payment: every order gets one of these
 * versions, always the same one (from its id), so paid orders per version show which sells best.
 * `link`: the perk about sending one link, shown only when the film goes on our channel.
 */
export const PERKS_TEST_SINCE = "2026-12-05T17:00:00Z";

export type Perk = { lead: string; text: string; link?: boolean };

export const PERK_VARIANTS: ReadonlyArray<{ name: string; perks: Perk[] }> = [
  {
    name: "emocjonalna",
    perks: [
      { lead: "Podaruj więcej niż zwykły prezent.", text: "Spraw, by bliska osoba poczuła się naprawdę wyjątkowo." },
      { lead: "Łatwo wyślesz, nawet przez SMS.", text: "Sprawisz niespodziankę niezależnie od tego, gdzie jesteś.", link: true },
      { lead: "Jednorazowy zakup, radość na lata.", text: "Do piosenki i teledysku można wracać bez ograniczeń." },
    ],
  },
  {
    name: "uzasadniająca cenę",
    perks: [
      { lead: "Prezent, którego nikt inny nie podaruje.", text: "Wyjątkowa piosenka stworzona specjalnie dla bliskiej osoby." },
      { lead: "Bez wychodzenia z domu.", text: "Gotowy prezent otrzymasz na e-mail i wyślesz nawet przez SMS.", link: true },
      { lead: "Znacznie więcej niż chwilowa przyjemność.", text: "W przeciwieństwie do kwiatów czy słodyczy ten prezent zostanie na lata." },
    ],
  },
  {
    name: "osobista",
    perks: [
      { lead: "Pokaż, jak wiele dla Ciebie znaczy.", text: "Podaruj piosenkę, która powstała właśnie z myślą o tej osobie." },
      { lead: "Zaskocz ją w dowolnym miejscu.", text: "Wystarczy jeden link wysłany nawet przez SMS.", link: true },
      { lead: "Stwórz wspomnienie na całe życie.", text: "Każde kolejne odsłuchanie może przywołać emocje z dnia otrzymania prezentu." },
    ],
  },
  {
    name: "krótka i sprzedażowa",
    perks: [
      { lead: "Jedyny taki prezent.", text: "Osobista piosenka i teledysk stworzone specjalnie dla bliskiej osoby." },
      { lead: "Gotowy do wręczenia w kilka minut.", text: "Łatwo wyślesz, nawet przez SMS.", link: true },
      { lead: "Płacisz tylko raz.", text: "Piosenkę i teledysk możesz zachować na zawsze." },
    ],
  },
  {
    name: "budująca wartość",
    perks: [
      { lead: "Niepowtarzalny prezent zamiast kolejnej zwykłej niespodzianki.", text: "Podaruj coś naprawdę osobistego." },
      { lead: "Spraw radość bez względu na odległość.", text: "Wyślij gotowy prezent jednym linkiem, nawet przez SMS.", link: true },
      { lead: "Emocje, które nie kończą się po jednym dniu.", text: "Podaruj pamiątkę, do której bliska osoba będzie mogła wracać przez lata." },
    ],
  },
];

/** The version an order sees: fixed by its id, spread evenly. */
export function perksVariantFor(orderId: string): number {
  return createHash("sha256").update(`perks:${orderId}`).digest().readUInt32BE(0) % PERK_VARIANTS.length;
}
