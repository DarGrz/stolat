import { createHash } from "crypto";
import type { RecipientType } from "@/types/order";
import { GIFT_VISUAL_STYLE } from "@/services/visuals/brand-style";

/**
 * Creative rules per recipient (StoLatCi.pl production spec, 2026-11):
 *  - women get a warm mature MALE singer and voice, men get a warm FEMALE singer and voice,
 *  - the level of romance follows the relation (partner → romantic serenade, family → warm
 *    and respectful, friends → festive), never flirting with parents/grandparents,
 *  - one consistent music style for all songs.
 */

type Romance = "romantic" | "family" | "festive";

export interface RecipientProfile {
  recipientGender: "female" | "male";
  vocal: "male" | "female";
  romance: Romance;
  /** Polish label of the relation for the lyrics model. */
  relation: string;
  /** Lyrics perspective (Polish). */
  perspective: string;
}

const P = (
  recipientGender: "female" | "male",
  romance: Romance,
  relation: string,
  perspective: string
): RecipientProfile => ({
  recipientGender,
  vocal: recipientGender === "female" ? "male" : "female",
  romance,
  relation,
  perspective,
});

export const RECIPIENT_PROFILES: Record<RecipientType, RecipientProfile> = {
  partnerka: P("female", "romantic", "żona / partnerka zamawiającego",
    "Śpiewa mężczyzna do ukochanej kobiety: czule, romantycznie, z podziwem, w pierwszej osobie (ja → ty). Bez kiczu i bez erotyki."),
  partner: P("male", "romantic", "mąż / partner zamawiającej",
    "Śpiewa kobieta do ukochanego mężczyzny: czule, romantycznie, z odrobiną zalotności, w pierwszej osobie (ja → ty). Bez kiczu i bez erotyki."),
  mama: P("female", "family", "mama",
    "Piosenka w imieniu dziecka (dzieci) dla mamy: wdzięczność, ciepło domu, troska, życzenia zdrowia i radości. Zwracaj się do mamy bezpośrednio. Bez wątków romantycznych."),
  tata: P("male", "family", "tata",
    "Piosenka w imieniu dziecka (dzieci) dla taty: szacunek, wdzięczność, humor z przymrużeniem oka, życzenia zdrowia. Zwracaj się do taty bezpośrednio. Bez wątków romantycznych."),
  babcia: P("female", "family", "babcia",
    "Piosenka w imieniu wnuków dla babci: wdzięczność, wspomnienia, ciepło, życzenia zdrowia i wielu wspólnych lat. Bez wątków romantycznych."),
  dziadek: P("male", "family", "dziadek",
    "Piosenka w imieniu wnuków dla dziadka: szacunek, wdzięczność, wspomnienia, humor, życzenia zdrowia. Bez wątków romantycznych."),
  przyjaciolka: P("female", "festive", "przyjaciółka / koleżanka",
    "Piosenka od przyjaciół dla przyjaciółki: radość, wspólne chwile, humor, życzenia szczęścia. Bez wątków romantycznych."),
  przyjaciel: P("male", "festive", "przyjaciel / kolega",
    "Piosenka od przyjaciół dla przyjaciela: radość, wspólne chwile, humor z przymrużeniem oka, życzenia szczęścia i sukcesów. Bez wątków romantycznych."),
};

/** Fallback for orders placed before the "Dla kogo?" field existed. */
export function resolveRecipientType(type: RecipientType | undefined, name: string): RecipientType {
  if (type) return type;
  return /a$/i.test(name.trim()) ? "przyjaciolka" : "przyjaciel";
}

// ─── Music (one consistent style) ───────────────────────────────────────────

const BASE_MUSIC_PROMPT =
  "Polish romantic birthday folk-pop, melodic acoustic guitar, expressive violin, subtle accordion, warm emotional vocals, uplifting catchy chorus, elegant modern production, joyful and heartfelt celebration, memorable melody, natural Polish pronunciation, immediate vocal chorus opening, no long instrumental introduction, no spoken introduction.";

export function buildMusicStyle(profile: RecipientProfile): { style: string; exclude: string } {
  const voice =
    profile.vocal === "male"
      ? "Warm, mature male lead vocal only."
      : "Melodic, warm female lead vocal only.";
  return {
    style: `Vocals start at 0:00 with the chorus — no instrumental intro. ${BASE_MUSIC_PROMPT} Light touch of melodic disco polo groove, melodic bass, light drums. ${voice}`,
    exclude: [
      profile.vocal === "male" ? "female vocals" : "male vocals",
      "instrumental intro, intro, long intro, instrumental opening, build-up, spoken introduction, rap, heavy metal, EDM, sad ballad, excessive autotune, robotic vocals",
    ].join(", "),
  };
}

// ─── Graphic (thumbnail + video source, typography included) ────────────────

/** Deterministic variety per order — different look for every order, reproducible on retry. */
function pick<T>(items: readonly T[], seed: string, salt: string): T {
  const h = createHash("sha256").update(`${seed}:${salt}`).digest();
  return items[h.readUInt32BE(0) % items.length];
}

const SCENERIES = [
  "a sunlit ivory plaster studio with an ivory gift box tied in burgundy satin",
  "a shaded garden terrace with cream linen and a ribbon-wrapped bouquet",
  "a warm music room with champagne headphones beside a handwritten envelope turned face down",
];
const FLOWERS = ["deep red roses", "red and blush roses", "red roses and peonies", "crimson roses with eucalyptus"];
const INSTRUMENTS_MAN = ["a vintage microphone", "an acoustic guitar", "a classic microphone on a stand", "a violin resting on his shoulder"];
const INSTRUMENTS_WOMAN = ["a vintage microphone", "a classic microphone on a stand", "an acoustic guitar", "a microphone held close"];
const MAN_LOOKS = [
  "dark tousled hair and a trimmed beard",
  "short salt-and-pepper hair and light stubble",
  "wavy brown hair and a clean-shaven face",
  "dark slicked-back hair and a neat beard",
  "short greying hair and warm laugh lines",
];
const MAN_OUTFITS = ["a burgundy velvet jacket", "a warm taupe suit with an ivory shirt", "a cream linen shirt with rolled sleeves"];
const WOMAN_LOOKS = [
  "long glossy dark brown waves",
  "an elegant blonde updo",
  "shoulder-length auburn curls",
  "sleek black hair in soft waves",
  "honey-blonde hair in loose curls",
];
const WOMAN_GOWNS = ["a burgundy satin dress", "a champagne silk dress", "a blush linen dress with a brushed gold brooch"];

const ROMANCE_MOOD: Record<Romance, string> = {
  romantic: "An intimate, elegant serenade for a partner, with a warm romantic gaze.",
  family: "A heartfelt family celebration, expressing gratitude and warmth without flirting.",
  festive: "A joyful celebration for a friend, festive and playful without romance.",
};

const CAPTION_AREA = "Keep the bottom quarter of the frame visually quiet throughout: plain softly lit background, no faces, text, instruments or focal details. Karaoke is added later; do not draw captions.";

export function titleSubtitle(occasionType: string): string {
  if (occasionType === "imieniny") return "Piosenka imieninowa";
  if (occasionType === "urodziny") return "Piosenka urodzinowa";
  return "Piosenka z życzeniami";
}

/**
 * One high-quality 16:9 graphic with typography: YouTube thumbnail and video source at once.
 * `withText: false` is the fallback when the typography keeps failing verification.
 */
export function buildGraphicPrompt(params: {
  profile: RecipientProfile;
  name: string;
  subtitle: string;
  occasion: string;
  seed: string;
  hobbies?: string;
  withText?: boolean;
  /** "vertical" = 9:16 graphic for YouTube Shorts. */
  orientation?: "horizontal" | "vertical";
}): string {
  const vertical = params.orientation === "vertical";
  const { profile, name, subtitle, seed } = params;
  const s = (list: readonly string[], salt: string) => pick(list, seed, salt);
  const forWoman = profile.recipientGender === "female";
  const audience = "for a mature audience aged 30–65";
  const singer = forWoman
    ? `Feature a charismatic handsome mature male singer aged about 35–50 with ${s(MAN_LOOKS, "look")}, wearing ${s(MAN_OUTFITS, "outfit")}, expressive eyes, natural facial features and a warm ${profile.romance === "romantic" ? "romantic" : "kind"} gaze directed toward the viewer, with ${s(INSTRUMENTS_MAN, "instrument")}.`
    : `Feature an attractive, elegant adult woman singer aged about 30–45 with ${s(WOMAN_LOOKS, "look")}, wearing ${s(WOMAN_GOWNS, "gown")}, a warm gaze and a natural smile directed toward the viewer, with ${s(INSTRUMENTS_WOMAN, "instrument")}.`;
  const hobby = params.hobbies ? ` Add one subtle, tasteful background detail inspired by: ${params.hobbies}.` : "";
  const text =
    params.withText === false
      ? "No text, no letters anywhere in the image."
      : `Set the name exactly as provided in large deep burgundy editorial serif type: "${name}". Below it set the exact Polish subtitle in a simple dark sans serif: "${subtitle}". Use a plain ivory area with generous safe margins, ${vertical ? "in the upper third above the singer" : "on the left, with the singer on the right"}. Keep faces, ribbons and flowers outside the lettering. Both lines must read at thumbnail size; retain Polish diacritics. No additional text.`;

  return [
    `Create a personalized musical gift card that doubles as a music video thumbnail ${audience}.`,
    GIFT_VISUAL_STYLE,
    `The occasion is ${JSON.stringify(params.occasion)}. Choose one subtle prop specific to this occasion, not to an unrelated celebration. Do not print the occasion as extra text.`,
    singer,
    `Setting: ${s(SCENERIES, "scenery")}, with a small arrangement of ${s(FLOWERS, "flowers")} at the edge of the frame.${hobby}`,
    ROMANCE_MOOD[profile.romance],
    "Premium cinematic photography, realistic skin texture, rich colors, sophisticated composition, highly detailed, high-quality image. Original, non-celebrity face.",
    text,
    CAPTION_AREA,
    `No watermarks. No logos. No artificial-looking faces. No cartoon aesthetic. ${vertical ? "Vertical 9:16 portrait composition: center the singer's face in the middle third." : "Widescreen 16:9 composition."}`,
  ].join(" ");
}

export function buildAnimationPrompt(occasion: string, profile: RecipientProfile, seconds: number) {
  return [
  `Transform the supplied gift card into a ${seconds}-second musical greeting for the occasion ${JSON.stringify(occasion)}.`,
  ROMANCE_MOOD[profile.romance],
  CAPTION_AREA,
  "Preserve the original composition, character identity, facial features, clothing, colors and typography.",
  "Keep the original soft ivory light and burgundy accents stable. Animate only details already present: a slight movement of a satin ribbon or flower, natural blinking and subtle breathing. Do not introduce stage lights, confetti or color shifts.",
  "Keep all existing text perfectly static, sharp, readable and unchanged throughout the entire video.",
  "Keep the camera mostly static. No scene transitions, no cuts, no sudden movement, no camera shaking, no facial distortion, no exaggerated mouth movement, no lip synchronization.",
  "Create a seamless loop: the last frame should match the first frame.",
  "Do not add new objects or text.",
].join(" ");
}
