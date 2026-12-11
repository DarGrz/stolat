/**
 * Which background the order wizard shows (public/images/kreator, made once with
 * scripts/wizard-art/make.ts, no lettering): the gift motif once it is chosen, before that the occasion.
 */
const OCCASION_ART: Record<string, string> = {
  "Święta": "swieta",
  "Mikołaj": "mikolaj",
  "Urodziny": "urodziny",
  "Imieniny": "imieniny",
  "Rocznica": "rocznica",
  "Na przeprosiny": "przeprosiny",
  "Bez okazji": "bez-okazji",
  "Inna okazja": "inna",
  // "Inna okazja" picks that fit an occasion picture.
  "Walentynki": "rocznica",
  "Ślub": "rocznica",
  "Zaręczyny": "rocznica",
  "Dzień Matki": "imieniny",
  "Dzień Babci": "imieniny",
  "Dzień Kobiet": "imieniny",
  "Podziękowanie": "imieniny",
};

const SINGERS = ["mezczyzna", "kobieta", "duet", "zespol"];
/** Motifs with a picture of their own; other musicians share "muzycy". */
const MOTIF_ART = new Set(["tort", "balony", "roze", "niespodzianka", "choinka", "mikolaj", "lata80", "lata60"]);

function motifArt(motif: string): string | null {
  if (!motif) return null;
  if (SINGERS.includes(motif)) return "postacie";
  return MOTIF_ART.has(motif) ? motif : "muzycy";
}

export interface WizardArtInput {
  step: number;
  /** The step with the gift motifs; from there on the chosen motif sets the picture. */
  motifStep: number;
  occasion: string;
  customOccasion: string;
  motif: string;
  /** Christmas tiles choose the motif themselves: their picture stays the occasion's. */
  christmasPick: boolean;
  /** The singers or musicians card is open. */
  characters: boolean;
}

export function wizardArt(a: WizardArtInput): string {
  let id = "start";
  if (a.occasion) id = (a.occasion === "Inna okazja" && OCCASION_ART[a.customOccasion]) || OCCASION_ART[a.occasion] || "inna";
  if (!a.christmasPick && a.step >= a.motifStep) id = motifArt(a.motif) ?? (a.characters ? "muzycy" : id);
  return `/images/kreator/${id}.webp`;
}

/** "Piosenka dla …" before the name is typed. */
export const RECIPIENT_GENITIVE: Record<string, string> = {
  mama: "mamy", tata: "taty", zona: "żony", maz: "męża", partnerka: "ukochanej", partner: "ukochanego",
  corka: "córki", syn: "syna", babcia: "babci", dziadek: "dziadka", siostra: "siostry", brat: "brata",
  przyjaciolka: "przyjaciółki", przyjaciel: "przyjaciela", inna: "bliskiej osoby",
};
