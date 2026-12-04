/**
 * "Muzycy": bands and characters the customer can put on the card instead of plain singers.
 * They are drawn on the card and shape the arrangement of the song; they are not lip-synced
 * (the film uses the card animation). The lead voice follows the usual rule.
 */
import type { Ensemble, Performance } from "@/types/order";

export interface EnsembleSpec {
  /** Label in the order form, summary, payment and admin. */
  label: string;
  /** "orchestra" = a singer with musicians behind; "solo" = one performer. */
  kind: Performance["kind"];
  /** A fixed lead voice; otherwise the opposite sex of the recipient (like the band). */
  lead?: Performance["lead"];
  /** Who is on the card. `{{singer}}` = the lead singer's description. */
  performers: string;
  /** What they wear (replaces the generic elegant attire). */
  attire: string;
  /** The accompaniment added to the music style. */
  music: string;
  /** What the card check looks for, loosely (costumes, head count and playing technique don't matter). */
  check: string;
  /** A card without people, when no card with the musicians passed the check: their instruments, not a cake. */
  fallback: string;
}

export const ENSEMBLES: Record<Ensemble, EnsembleSpec> = {
  orkiestra_deta: {
    label: "Orkiestra dęta",
    kind: "orchestra",
    performers: "{{singer}}, singing in front of a festive Polish brass band (orkiestra dęta): smiling musicians playing shiny trumpets, trombones, a big tuba and a bass drum.",
    attire: "The singer wears an elegant festive outfit; the musicians wear matching navy-blue band uniforms with gold braid, gold buttons and peaked caps.",
    music: "Accompanied by a lively Polish brass band (orkiestra dęta): bright trumpets, trombones, a tuba bass line and snare drum, festive oom-pah rhythm.",
    check: "a singer with a festive brass band in band uniforms.",
    fallback: "The main motif is a festive still life of shiny brass band instruments: trumpets, a trombone, a big tuba and a bass drum with a navy-and-gold band cap on it, the clear centre of attention, with no people.",
  },
  orkiestra_gornicza: {
    label: "Orkiestra górnicza",
    kind: "orchestra",
    performers: "{{singer}}, singing in front of a Polish miners' brass band (orkiestra górnicza): proud musicians playing gleaming trumpets, trombones, horns, a tuba and a bass drum.",
    attire: "The singer wears an elegant festive outfit; the musicians wear traditional black Polish miners' gala uniforms with rows of gold buttons and tall black shako hats with feather plumes.",
    music: "Accompanied by a ceremonial Polish miners' brass band (orkiestra górnicza): full brass section, trumpets and tubas, solemn yet joyful march rhythm with snare and bass drum.",
    check: "a singer with a Polish miners' brass band in black gala uniforms.",
    fallback: "The main motif is a festive still life of a Polish miners' brass band: gleaming trumpets and a tuba, a bass drum and a black miner's shako hat with a feather plume, the clear centre of attention, with no people.",
  },
  gorale: {
    label: "Zespół góralski",
    kind: "orchestra",
    performers: "{{singer}}, singing in front of a Polish highlander band (kapela góralska) from the Tatra mountains: musicians playing violins and a bowed double bass, with wooden mountain huts and peaks suggested in the background.",
    attire: "Everyone wears traditional Polish highlander (góral) costume: men in white felt trousers with embroidered parzenica patterns, white shirts, decorated leather belts and black felt hats with a band of small shells; women in flowered skirts, white blouses, embroidered velvet bodices and coral beads.",
    music: "Accompanied by a Polish highlander (góralska) string band: energetic violins and a bowed double bass, spirited Podhale folk rhythm with joyful highland calls.",
    check: "a singer with a Polish highlander (góral) band in folk costume.",
    fallback: "The main motif is a Polish highlander still life: a violin and a double bass leaning by a wooden mountain hut, a black góral hat with shells and a parzenica-embroidered cloth, Tatra peaks behind, the clear centre of attention, with no people.",
  },
  folk: {
    label: "Zespół folklorystyczny",
    kind: "orchestra",
    performers: "{{singer}}, singing in front of a colourful Polish folk song-and-dance ensemble (zespół folklorystyczny): musicians with a violin, an accordion and a small drum, and dancers in a cheerful pose.",
    attire: "Everyone wears colourful traditional Polish folk costumes: women in bright striped Łowicz skirts, embroidered bodices and flower wreaths with long ribbons; men in embroidered waistcoats, white shirts and red krakowiak caps with peacock feathers.",
    music: "Accompanied by a Polish folk ensemble: violin, accordion, bass and drum, lively oberek and krakowiak rhythm, cheerful folk chorus.",
    check: "a singer with a Polish folk ensemble in colourful folk costumes.",
    fallback: "The main motif is a colourful Polish folk still life: a violin, an accordion and a small drum with a flower wreath with long ribbons and a striped Łowicz cloth, the clear centre of attention, with no people.",
  },
  akordeon: {
    label: "Król akordeonu",
    kind: "solo",
    lead: "male",
    performers: "A charismatic, warmly smiling accordion virtuoso, the king of the accordion, singing while playing a shiny red-and-pearl accordion with gold details, a small golden crown pin on his lapel.",
    attire: "He wears a festive embroidered waistcoat, a crisp white shirt with rolled sleeves and a red neckerchief.",
    music: "A virtuoso accordion leads the arrangement with fast joyful runs and rich chords, lively party (biesiadna) feel, bass and light drums.",
    check: "an accordion player singing.",
    fallback: "The main motif is a shiny red-and-pearl accordion with gold details and a small golden crown resting on it, the clear centre of attention, with no people.",
  },
  kot: {
    label: "Kot w butach",
    kind: "solo",
    lead: "male",
    performers: "A charming anthropomorphic ginger tabby cat standing upright like a storybook fairy-tale hero, singing into a vintage microphone — an original illustration-style character, not any film character.",
    attire: "The cat wears tall brown leather boots with folded cuffs, a wide-brimmed hat with a long white feather and a short red cape; its fur, whiskers and green eyes are rendered in rich detail.",
    music: "Playful, charming arrangement with pizzicato strings, Spanish guitar flourishes and light castanets.",
    check: "an anthropomorphic ginger cat in boots, a feathered hat and a cape, singing.",
    fallback: "The main motif is a fairy-tale still life: tall brown leather boots, a wide-brimmed hat with a long white feather and a small red cape beside a vintage microphone, the clear centre of attention, with no people or animals.",
  },
};

export function ensembleSpec(performance: Performance | undefined): EnsembleSpec | undefined {
  return performance?.ensemble ? ENSEMBLES[performance.ensemble] : undefined;
}
