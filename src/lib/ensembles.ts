/**
 * "Muzycy": bands and characters the customer can put on the card instead of plain singers.
 * They are drawn on the card and shape the arrangement of the song; they are not lip-synced
 * (the film uses the card animation). The lead voice follows the usual rule.
 */
import type { Ensemble, Performance } from "@/types/order";

export interface EnsembleSpec {
  /** Label in the order form, summary, payment and admin. */
  label: string;
  /** "orchestra" = a band, "solo" = one performer; this sets the lead voice of the song, not who is drawn. */
  kind: Performance["kind"];
  /** A fixed lead voice; otherwise the opposite sex of the recipient (like the band). */
  lead?: Performance["lead"];
  /** Who is on the card: everyone plays an instrument, nobody sings into a microphone. */
  performers: string;
  /** What they wear (replaces the generic elegant attire). */
  attire: string;
  /** The accompaniment added to the music style. */
  music: string;
  /** A musical era (Lata 60/80): its music replaces the whole default genre, not only the accompaniment. */
  era?: boolean;
  /** A Christmas character: its festive accompaniment only for a Christmas song (see christmas-song.ts). */
  christmas?: boolean;
  /** The accompaniment outside Christmas (birthday, name day). */
  offSeasonMusic?: string;
  /** Who sings, replacing the usual lead voice (the character itself, not a singer). */
  voice?: string;
  /** What the card check looks for, loosely (costumes, head count and playing technique don't matter). */
  check: string;
  /** A card without people, when no card with the musicians passed the check: their instruments, not a cake. */
  fallback: string;
  /** The exact head count matters (the Three Kings: always all three). */
  count?: number;
}

export const ENSEMBLES: Record<Ensemble, EnsembleSpec> = {
  orkiestra_deta: {
    label: "Orkiestra dęta",
    kind: "orchestra",
    performers: "A festive Polish brass band (orkiestra dęta) of four or five smiling musicians, every one of them playing an instrument: shiny trumpets, a trombone, a big tuba and a bass drum.",
    attire: "The musicians wear matching navy-blue band uniforms with gold braid, gold buttons and peaked caps.",
    music: "Accompanied by a lively Polish brass band (orkiestra dęta): bright trumpets, trombones, a tuba bass line and snare drum, festive oom-pah rhythm.",
    check: "a brass band in band uniforms, the musicians playing brass instruments or a drum, with no singer holding a microphone.",
    fallback: "The main motif is a festive still life of shiny brass band instruments: trumpets, a trombone, a big tuba and a bass drum with a navy-and-gold band cap on it, the clear centre of attention, with no people.",
  },
  orkiestra_gornicza: {
    label: "Orkiestra górnicza",
    kind: "orchestra",
    performers: "A Polish miners' brass band (orkiestra górnicza) of four or five proud musicians, every one of them playing an instrument: gleaming trumpets, a trombone, a horn, a tuba and a bass drum.",
    attire: "The musicians wear traditional black Polish miners' gala uniforms with rows of gold buttons and tall black shako hats with feather plumes.",
    music: "Accompanied by a ceremonial Polish miners' brass band (orkiestra górnicza): full brass section, trumpets and tubas, solemn yet joyful march rhythm with snare and bass drum.",
    check: "a miners' brass band in black gala uniforms, the musicians playing brass instruments or a drum, with no singer holding a microphone.",
    fallback: "The main motif is a festive still life of a Polish miners' brass band: gleaming trumpets and a tuba, a bass drum and a black miner's shako hat with a feather plume, the clear centre of attention, with no people.",
  },
  gorale: {
    label: "Zespół góralski",
    kind: "orchestra",
    performers: "A Polish highlander band (kapela góralska) from the Tatra mountains, three or four cheerful musicians, every one of them playing an instrument: violins and a double bass, with wooden mountain huts and peaks suggested in the background.",
    attire: "Everyone wears traditional Polish highlander (góral) costume: men in white felt trousers with embroidered parzenica patterns, white shirts, decorated leather belts and black felt hats with a band of small shells; women in flowered skirts, white blouses, embroidered velvet bodices and coral beads.",
    music: "Accompanied by a Polish highlander (góralska) string band: energetic violins and a bowed double bass, spirited Podhale folk rhythm with joyful highland calls.",
    check: "a Polish highlander (góral) band in folk costume, the musicians playing string instruments, with no singer holding a microphone.",
    fallback: "The main motif is a Polish highlander still life: a violin and a double bass leaning by a wooden mountain hut, a black góral hat with shells and a parzenica-embroidered cloth, Tatra peaks behind, the clear centre of attention, with no people.",
  },
  folk: {
    label: "Zespół folklorystyczny",
    kind: "orchestra",
    performers: "A colourful Polish folk band (zespół folklorystyczny) of three or four cheerful musicians, every one of them playing an instrument: a violin, an accordion, a double bass and a small drum.",
    attire: "Everyone wears colourful traditional Polish folk costumes: women in bright striped Łowicz skirts, embroidered bodices and flower wreaths with long ribbons; men in embroidered waistcoats, white shirts and red krakowiak caps with peacock feathers.",
    music: "Accompanied by a Polish folk ensemble: violin, accordion, bass and drum, lively oberek and krakowiak rhythm, cheerful folk chorus.",
    check: "a Polish folk band in colourful folk costumes, the musicians playing instruments, with no singer holding a microphone.",
    fallback: "The main motif is a colourful Polish folk still life: a violin, an accordion and a small drum with a flower wreath with long ribbons and a striped Łowicz cloth, the clear centre of attention, with no people.",
  },
  akordeon: {
    label: "Król akordeonu",
    kind: "solo",
    lead: "male",
    performers: "A charismatic, warmly smiling accordion virtuoso, the king of the accordion, playing a shiny red-and-pearl accordion with gold details, a small golden crown pin on his lapel.",
    attire: "He wears a festive embroidered waistcoat, a crisp white shirt with rolled sleeves and a red neckerchief.",
    music: "A virtuoso accordion leads the arrangement with fast joyful runs and rich chords, lively party (biesiadna) feel, bass and light drums.",
    check: "a man playing an accordion, with no microphone.",
    fallback: "The main motif is a shiny red-and-pearl accordion with gold details and a small golden crown resting on it, the clear centre of attention, with no people.",
  },
  kot: {
    label: "Kot w butach",
    kind: "solo",
    lead: "male",
    performers: "A charming anthropomorphic ginger tabby cat standing upright like a storybook fairy-tale hero, playing a Spanish guitar with flair, an original illustration-style character, not any film character.",
    attire: "The cat wears tall brown leather boots with folded cuffs, a wide-brimmed hat with a long white feather and a short red cape; its fur, whiskers and green eyes are rendered in rich detail.",
    music: "Playful, charming arrangement with pizzicato strings, Spanish guitar flourishes and light castanets.",
    check: "an anthropomorphic ginger cat in boots, a feathered hat and a cape, playing a guitar, with no microphone.",
    fallback: "The main motif is a fairy-tale still life: tall brown leather boots, a wide-brimmed hat with a long white feather and a small red cape beside a Spanish guitar, the clear centre of attention, with no people or animals.",
  },
  lata80: {
    label: "Lata 80",
    kind: "orchestra",
    era: true,
    // The eras are always sung by a man (owner's decision, 2026-12-08).
    lead: "male",
    performers: "A Polish 1980s new wave and rock band on a Polish TV concert stage of that time, every one of them playing an instrument: a guitarist with a white electric guitar, a bass guitarist, a keyboard player at a 1980s synthesizer and a drummer at a drum kit with electronic pads.",
    attire: "They look like a Polish band from 1980s Polish television and festival stages, not American: oversized pastel and grey blazers with rolled-up sleeves over striped or plain T-shirts, narrow leather ties, high-waisted pleated trousers, short blow-dried or slightly spiky hair, one with a moustache; no sunglasses, no bandanas, no long rock hair. Behind them a 1980s Polish TV studio stage with geometric neon frames, coloured spotlights and light haze.",
    music: "1980s Polish rock, new wave, clean Stratocaster guitar, lush chorus effect, chimey single-coil tone, snappy funky rhythm guitar, melodic singing overdrive solo, bright vintage mix.",
    check: "a 1980s new wave band in blazers or T-shirts, the musicians playing electric guitars, a bass, a synthesizer or drums, with no singer holding a microphone.",
    fallback: "The main motif is a 1980s rock still life: a white Stratocaster electric guitar leaning on a vintage amplifier, a retro synthesizer keyboard and a cassette tape under colourful neon stage lights, the clear centre of attention, with no people.",
  },
  lata60: {
    label: "Lata 60",
    kind: "orchestra",
    era: true,
    // The eras are always sung by a man (owner's decision, 2026-12-08).
    lead: "male",
    // Polish big-beat, not a British band: matching suits and mop-tops read as a real band and the video
    // model refuses them (2026-12-11).
    performers: "A cheerful Polish 1960s big-beat band (bigbit) of four musicians in their twenties on a small Polish dance-hall stage, every one of them playing an instrument: two guitarists with vintage Eastern European electric guitars and a small tube amplifier, a bass guitarist and a drummer at a classic drum kit with a bass drum. Original, clearly different faces, not resembling any real band.",
    attire: "They look like a Polish big-beat band from 1960s Polish dance halls and student clubs, not British or American: each dressed differently, a light-grey jacket, a dark-green cardigan, a checked jacket and a white shirt with a thin knitted tie, short side-parted or combed-back hair, one with wavy hair, no fringes over the eyebrows, no matching suits. Behind them a 1960s Polish dance hall with a curtain, paper lanterns and warm vintage stage lights.",
    music: "1960s rock, classic beat, vintage tube amp guitar, warm spring reverb, jangly rhythm guitar, energetic male vocals, backing vocal harmonies, punchy analog drums, warm retro mono mix.",
    check: "a 1960s big-beat band in jackets, cardigans or shirts, the musicians playing electric guitars, a bass or drums, with no singer holding a microphone.",
    fallback: "The main motif is a 1960s beat still life: a vintage electric guitar leaning on a small tube amplifier, a classic drum kit and a vinyl single under warm vintage stage lights, the clear centre of attention, with no people.",
  },
  mikolaj: {
    label: "Święty Mikołaj",
    kind: "solo",
    lead: "male",
    performers: "A jolly, warmly smiling Santa Claus (Święty Mikołaj) with a full curly white beard, rosy cheeks and twinkling eyes, joyfully ringing a pair of golden sleigh bells, a big sack of colourfully wrapped gifts beside him, an original illustration-style character.",
    attire: "He wears the classic red suit with white fur trim, a wide black belt with a gold buckle, black boots and a red hat with a white pompom.",
    music: "Festive Christmas arrangement: jingling sleigh bells, glockenspiel, warm brass and a cheerful swing rhythm.",
    christmas: true,
    offSeasonMusic: "Light jingling sleigh bells as Santa's signature sound.",
    voice: "The lead vocal is sung by Santa Claus himself: a warm, deep, jolly older male bass-baritone voice, hearty, smiling and grandfatherly, singing clearly and melodically (not speaking). Male lead vocal only.",
    check: "Santa Claus in a red suit with a white beard, ringing bells or holding gifts, with no microphone.",
    fallback: "The main motif is a festive Christmas still life: Santa's red hat with a white pompom on a big sack of wrapped gifts, golden sleigh bells and fir twigs, the clear centre of attention, with no people.",
  },
  trzej_krolowie: {
    label: "Trzej Królowie",
    kind: "orchestra",
    lead: "male",
    performers: "Exactly three Wise Men (the Three Kings, Trzej Królowie), always all three together side by side in one group, never only one or two: warmly smiling, with jewelled golden crowns, one with a long white beard, one dark-haired with a short beard, one young; they make festive music together, one plays a small lute, one a hand drum and one rings golden bells, with their gift caskets of gold, frankincense and myrrh at their feet and a bright star shining above them.",
    attire: "They wear rich royal robes and capes in deep red, royal blue and emerald green with gold embroidery and fur trim.",
    music: "Festive Polish Christmas carol (kolęda) feel: bells, warm strings, a gentle hand drum and a joyful choir of male voices.",
    christmas: true,
    offSeasonMusic: "Warm strings, a gentle hand drum and a joyful choir of male voices.",
    check: "exactly three kings with crowns in royal robes together in one picture (never only one or two), with no microphone.",
    count: 3,
    fallback: "The main motif is a festive still life of the Three Kings' gifts: three ornate caskets of gold, frankincense and myrrh with three jewelled golden crowns beside them under a bright shining star, the clear centre of attention, with no people.",
  },
};

/** Musicians on the 16:9 card: they play, nobody holds a microphone (replaces the singers' layout). */
export const ENSEMBLE_LAYOUT = "The lettering stack fills the left half of the frame from near the top. The musicians fill the right half, seen from the waist up and large, every one of them clearly playing their instrument, looking at the viewer with joyful faces. Nobody sings into or holds a microphone. Their instruments, arms and hands are fully visible and never cover the lettering.";

/** Musicians on the 9:16 card. */
export const ENSEMBLE_VERTICAL = "Layout from the top: the recipient line as the huge hero lettering in the upper part, then the musicians in the centre of the frame, seen from the waist up and large, then the remaining lettering on a cream brush-stroke banner, ending no lower than two thirds of the image height. Below that only the musicians' bodies and instruments and small gift decorations in the bottom corners, with no lettering, because karaoke subtitles are added there. The musicians: {{performers}} Every one of them plays their instrument, nobody holds a microphone; joyful, natural faces, never a caricature. {{anatomy}} Their instruments and hands never cover any lettering; every line is readable at thumbnail size.";

/** How musicians move in the card animation (they play, they do not sing). */
export const ENSEMBLE_MOVE = "They stay on their side of the frame and play their instruments with lively, rhythmic movements, swaying to the music, and never move over the lettering. Nobody sings or speaks: their mouths stay closed in a warm smile (wind players keep their lips on the mouthpiece), with no lip movement at all; only their hands, arms, heads and bodies move. Keep the karaoke area unobstructed.";

/** The end of the musicians' animation, for a smooth loop (they keep playing, never start singing). */
export const ENSEMBLE_FINISH = "By the final seconds, the musicians have settled into gentle, continuous playing suitable for looping, mouths still closed.";

export function ensembleSpec(performance: Performance | undefined): EnsembleSpec | undefined {
  return performance?.ensemble ? ENSEMBLES[performance.ensemble] : undefined;
}
