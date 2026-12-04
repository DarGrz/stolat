import { genderOf } from "@/lib/names";
import { ENSEMBLES } from "@/lib/ensembles";
import { ENSEMBLE_MOTIFS, type Ensemble, type OrderMotif, type Performance, type RecipientType } from "@/types/order";

/**
 * The singers the customer chose under "Wokaliści": they are on the card and sing the song.
 * A duet (a man and a woman) and a band are led by a singer of the opposite sex of the recipient.
 */
export function performanceForMotif(motif: OrderMotif | undefined, recipientType: RecipientType | undefined): Performance | undefined {
  const opposite = recipientType && genderOf(recipientType) === "female" ? "male" : "female";
  if (motif && (ENSEMBLE_MOTIFS as readonly string[]).includes(motif)) {
    const spec = ENSEMBLES[motif as Ensemble];
    return { kind: spec.kind, lead: spec.lead ?? opposite, ensemble: motif as Ensemble };
  }
  switch (motif) {
    case "mezczyzna": return { kind: "solo", lead: "male" };
    case "kobieta": return { kind: "solo", lead: "female" };
    case "duet": return { kind: "duet", lead: recipientType && genderOf(recipientType) === "female" ? "male" : "female" };
    case "zespol": return { kind: "orchestra", lead: recipientType && genderOf(recipientType) === "female" ? "male" : "female" };
    default: return undefined;
  }
}
