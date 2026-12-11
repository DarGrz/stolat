import type { OrderMotif, PhotoCompanion } from "@/types/order";

/**
 * "Jak w podglądzie": the default card of every order (from 2026-12-11) looks like the picture
 * the order form shows: a light, warm photo of the occasion or gift motif in the upper part,
 * fading into a creamy band where our own code writes "Piosenka dla …", the occasion, the sender
 * and the wish in the form's script and serif (the image model writes nothing, so the name is
 * always right). The four mood styles (Wesoła, Zabawna, Wzruszająca, Uroczysta) are the
 * alternatives the customer can pick in "Zmień styl kartki".
 */
export const FORM_CARD_LOOK = "form" as const;

const STYLE = "Elegant warm photographic scene, soft natural window light, creamy ivory and blush pink tones with deep burgundy and soft gold accents, shallow depth of field with gentle bokeh, premium greeting-card aesthetic, cosy and emotional.";
const NO_TEXT = "Absolutely no text, no letters, no numbers, no writing, no logos.";

/** Scenes like the form's pictures (scripts/wizard-art/make.ts), for a wide card. */
const MOTIF_SCENES: Partial<Record<OrderMotif, string>> = {
  tort: "A festive table by a bright window: a tall elegant cream layered cake with fresh blush and burgundy roses and thin lit gold candles on a gold cake stand, a garland of burgundy, blush pink, cream and gold balloons behind it, warm fairy lights, a glass of champagne.",
  roze: "A lavish bouquet of deep red roses wrapped in cream paper with a burgundy satin ribbon on a table by a bright window, golden light, warm fairy lights around.",
  balony: "A big lavish bunch of glossy balloons in burgundy, blush pink, cream and gold by a bright window, a few streamers and warm fairy lights, a small cream cake with lit gold candles on a table.",
  niespodzianka: "An elegant cream gift box with a wide burgundy satin ribbon on a table by a bright window, golden light and sparkles rising out of it, roses and warm fairy lights around.",
  choinka: "A cosy Christmas living room by a window with snow outside: a beautifully decorated Christmas tree with warm fairy lights and burgundy and gold baubles, many wrapped presents beneath it.",
};

const OCCASION_SCENES: Record<string, string> = {
  imieniny: "A lush bouquet of blush roses, peonies and white flowers on a table by a bright window, a small gift box with a gold ribbon and a cream cake with lit gold candles, warm fairy lights.",
  rocznica: "A romantic evening table by a window: two champagne glasses, red and blush roses, softly glowing candles, rose petals, warm golden fairy lights in the background.",
  przeprosiny: "Two steaming cups of tea side by side on a table by a bright window, a single blush rose laid between them, a sealed cream envelope with a burgundy wax heart, soft morning light.",
  swieta: "A cosy Christmas living room by a window with snow outside: a decorated Christmas tree with warm lights and burgundy and gold baubles, wrapped presents under it.",
  inna: "An elegant cream gift box with a wide burgundy ribbon on a table by a bright window, roses, gold confetti and soft glowing bokeh.",
};

/**
 * The film's scenes of an order with the default card: the card's colours and mood instead of the
 * rustic family-album look (wooden tables, knitted blankets, terracotta), and never people.
 */
export const FORM_SCENE_LOOK = "Look of this picture, which overrides any colours or props named above: a simple, calm, natural photo with a light, airy feel, like the photos of a tasteful greeting card; soft natural window light with a gentle dreamy glow and a light airy haze, lifted soft highlights and a slightly soft-focus, wistful mood, as on the card; a creamy ivory and warm white palette with only small touches of blush pink, burgundy and soft gold. Restrained and uncluttered: one clear subject, at most a few props, plenty of calm empty space, no piles of flowers, no ribbons everywhere, no lavish table settings, no chandeliers, nothing ornate or luxurious. No people, faces, hands or silhouettes. No text, letters or numbers.";

export interface FormCardScene {
  occasionType: "urodziny" | "imieniny" | "custom";
  customOccasion?: string;
  motif?: OrderMotif;
}

function occasionScene(s: FormCardScene): string {
  if (s.occasionType === "imieniny") return OCCASION_SCENES.imieniny;
  const label = (s.customOccasion ?? "").toLocaleLowerCase("pl");
  if (/święt|swiet|wigili|gwiazdk|mikołaj|mikolaj|boże narodzenie/.test(label)) return OCCASION_SCENES.swieta;
  if (/rocznic|ślub|slub|walentyn|zaręczyn|zareczyn|wesel/.test(label)) return OCCASION_SCENES.rocznica;
  if (/przeprosin/.test(label)) return OCCASION_SCENES.przeprosiny;
  if (/imienin/.test(label)) return OCCASION_SCENES.imieniny;
  return s.occasionType === "urodziny" ? MOTIF_SCENES.tort! : OCCASION_SCENES.inna;
}

/** The picture behind the lettering, without people. */
/** The chosen gift's scene; "tort" is everyone's default, so other occasions show their own picture. */
function sceneFor(s: FormCardScene): string {
  const motif = s.motif === "tort" && s.occasionType !== "urodziny" ? undefined : s.motif;
  return (motif && MOTIF_SCENES[motif]) || occasionScene(s);
}

export function formCardBackgroundPrompt(s: FormCardScene): string {
  const scene = sceneFor(s);
  return `${scene} ${STYLE} Composition (wide 16:9): the main subject sits centred in the upper part of the frame, within the upper 55% of the height; the bottom 40% is a calm, softly out-of-focus creamy ivory tablecloth area with no objects. ${NO_TEXT} No people, no faces, no hands.`;
}

export interface FormPhotoPeople {
  recipientGender: "female" | "male";
  age?: number | null;
  companion: PhotoCompanion;
  /** A couple's occasion or a partner: the two are a couple. */
  romantic: boolean;
  /** The face-keeping rule shared with the other photo cards. */
  likeness: string;
}

/** "Teledysk z Twoich zdjęć" in the default look: the recipient (and a companion) in the same scene. */
export function formCardPhotoPrompt(s: FormCardScene, p: FormPhotoPeople): string {
  const scene = sceneFor(s);
  const noun = p.recipientGender === "female" ? "woman" : "man";
  const recipient = `The ${noun} being celebrated${p.age && p.age >= 18 ? `, about ${p.age}` : ""} is the person in the first reference photo: ${p.likeness}.`;
  const companion = p.companion === "self" ? `the person in the second reference photo (${p.likeness})`
    : p.companion === "woman" ? "an invented strikingly beautiful woman with the beauty of a fashion model, about 30 to 40 years old, long styled hair, elegant clothes (not a real or famous person)"
    : p.companion === "man" ? "an invented strikingly handsome man with the looks of a fashion model, about 30 to 40 years old, well groomed, elegant clothes (not a real or famous person)"
    : "";
  const people = !companion
    ? `${recipient} They sit at the table behind the cake or gift, smiling warmly at the camera.`
    : p.romantic
      ? `${recipient} Next to them, their partner: ${companion}. A happy couple, close together, an arm around each other, cheek to cheek, both smiling at the camera.`
      : `${recipient} Next to them: ${companion}. Two people close together like family or good friends, both smiling warmly at the camera, no romantic pose.`;
  return `${scene} ${people} Everyone has a natural, warm, relaxed smile with open eyes, like a flattering photo; elegant festive clothes instead of the clothes in the photos, nothing from the photos' backgrounds; only adults, nobody else in the scene. ${STYLE} Composition (wide 16:9): the people and the cake or gift sit centred in the upper part of the frame, within the upper 55% of the height, the faces well above the middle; the bottom 40% is a calm, softly out-of-focus creamy ivory tablecloth area with no objects. ${NO_TEXT}`;
}

export interface FormCardText {
  /** "dla Ewy" (the inflected card line). */
  recipient: string;
  /** "z okazji urodzin"; none for "Bez okazji". */
  occasion?: string;
  /** "od Pawła". */
  sender?: string;
  wish: string;
}

/** "Piosenka dla Ewy": the title's size so a long name still fits on one or two lines. */
export function formCardTitleSize(title: string): number {
  const n = title.length;
  return n <= 18 ? 140 : n <= 24 ? 118 : n <= 32 ? 96 : 80;
}
