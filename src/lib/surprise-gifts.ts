import { createHash } from "crypto";

/**
 * "Niespodzianka" in the order form: one of these gifts is drawn for the order and becomes
 * the main motif of the card and film. No people, so the card stays clean.
 */
export const SURPRISE_GIFTS: ReadonlyArray<{ label: string; scene: string }> = [
  { label: "Bukiet czerwonych róż", scene: "a lavish bouquet of deep red roses wrapped in cream paper with a satin bow" },
  { label: "Czerwony kabriolet z kokardą", scene: "a shiny red convertible car tied with a giant golden gift bow" },
  { label: "Szampan i fajerwerki", scene: "a sparkling tower of champagne glasses with golden fireworks bursting in the night sky behind it" },
  { label: "Szkatułka z biżuterią", scene: "an open velvet jewellery box with a sparkling necklace and earrings catching the light" },
  { label: "Wycieczka do Paryża", scene: "a vintage suitcase and two plane tickets in front of the Eiffel Tower glowing at dusk" },
  { label: "Tropikalna plaża", scene: "a tropical beach with palm trees, turquoise water and two colourful drinks at sunset" },
  { label: "Klucze do wymarzonej willi", scene: "golden keys with a ribbon in front of a beautiful dream villa with a lit garden" },
  { label: "Truskawki w czekoladzie", scene: "an elegant platter of chocolate-covered strawberries and fine pralines" },
  { label: "Szczeniaczek z kokardą", scene: "an adorable puppy with a red bow peeking out of an open gift box" },
  { label: "Kolacja przy świecach", scene: "a romantic candlelit dinner table for two with a glittering city view behind it" },
  { label: "Lot balonem", scene: "a colourful hot-air balloon floating over misty mountains at sunrise" },
  { label: "Jacht na morzu", scene: "a luxury white yacht on a calm sea at golden sunset" },
  { label: "Gwiaździste niebo", scene: "a magical starry night sky with shooting stars over a quiet landscape" },
  { label: "Domowe spa", scene: "a cosy home spa with candles, rose petals and a bathtub full of foam" },
  { label: "Złoty zegarek", scene: "an elegant gold wristwatch resting in an open luxury gift box" },
];

/** The gift for an order: always the same one for the same order id. */
export function pickSurpriseGift(orderId: string): { label: string; scene: string } {
  const n = createHash("sha256").update(`surprise:${orderId}`).digest().readUInt32BE(0);
  return SURPRISE_GIFTS[n % SURPRISE_GIFTS.length];
}

export function surpriseScene(label: string | undefined): string | undefined {
  return SURPRISE_GIFTS.find((g) => g.label === label)?.scene;
}
