import { createHash } from "node:crypto";
import { ENSEMBLE_MOTIFS } from "@/types/order";

/** Musicians with a demo film of their own (public/video/demo-zamowienie-<file>.mp4). */
const OWN_DEMO_FILMS: Record<string, string> = {
  mikolaj: "mikolaj", gorale: "gorale", orkiestra_gornicza: "gornicza", folk: "folk", akordeon: "akordeon", lata80: "lata80", lata60: "lata60", trzej_krolowie: "krolowie",
};

/**
 * The demo film of the order's choice. Christmas, Santa, the Three Kings, characters and musicians keep
 * their films (as live on 2026-12-11); from that evening birthdays (cake, balloons, surprise), name days
 * and apologies (and the red roses from 12-12) have their own films with quiet evening wish scenes and a gift.
 * Anything else keeps the Christmas tree film, as before.
 */
export function demoFilmFor(motif: string | undefined, christmas: boolean, occasionType: string, customOccasion?: string): string {
  if (motif && OWN_DEMO_FILMS[motif]) return OWN_DEMO_FILMS[motif];
  if (motif && ["mezczyzna", "kobieta", "duet", "zespol"].includes(motif)) return "postacie";
  if (motif && (ENSEMBLE_MOTIFS as readonly string[]).includes(motif)) return "muzycy";
  if (christmas || motif === "choinka") return "choinka";
  if (/przeprosin/i.test(customOccasion ?? "")) return "przeprosiny";
  if (motif === "niespodzianka") return "niespodzianka";
  if (occasionType === "imieniny") return "imieniny";
  if (motif === "balony") return "balony";
  if (motif === "roze") return "roze";
  if (occasionType === "urodziny" || motif === "tort") return "tort";
  return "choinka";
}

/**
 * A/B test of the wish scenes in the demo films (from 2026-12-12): A shows the big wishes (health,
 * love, happiness…), B the small everyday ones (a fireplace, a bath, a record player…), both quiet
 * evening scenes with a gift. Fixed by the order id, apart from the "Wersja 2" test; the funnel
 * (scripts/preview-funnel.ts) compares pay taps and payments.
 */
export const DEMO_SCENES_SINCE = "2026-12-11T23:12:00Z";
export const DEMO_SCENES_TESTED: ReadonlySet<string> = new Set(["tort", "roze", "niespodzianka", "imieniny", "przeprosiny", "balony"]);

export function demoScenesB(orderId: string): boolean {
  return createHash("sha256").update(`demo-scenes:${orderId}`).digest().readUInt32BE(0) % 2 === 0;
}
