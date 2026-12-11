import type { AiConfig } from "@/lib/ai-config/schema";
import type { OrderRecord } from "@/types/order";
import { ensembleSpec } from "@/lib/ensembles";
import type { OrderMotif, Performance, PhotoCompanion } from "@/types/order";
import { dedicationInstructions, performerDescription, RECIPIENT_PROFILES, resolveRecipientType, type CardDedication } from "@/workflows/production/profiles";

/** A band or character (ensemble) drawn in the new looks: who they are and what they wear; they play, nobody sings into a microphone. */
function bandLine(cfg: AiConfig, performance: Performance | undefined, ownStage = true): string | undefined {
  const spec = ensembleSpec(performance);
  if (!performance || !spec) return undefined;
  // Without their own stage (the moving card) they play in the card's warm, bright room.
  const attire = ownStage ? spec.attire : spec.attire.replace(/\s*Behind them[^.]*\./g, "");
  return `${performerDescription(cfg, performance)} ${attire} They fill one side of the frame, natural and attractive, never caricatures; nobody sings into a microphone, and the lettering never covers their faces or hands.`;
}

/** Like the other cards: one big lettering block on the left, the scene (and the band) on the right. */
function layoutLine(orientation: "horizontal" | "vertical"): string {
  return orientation === "vertical"
    ? "Layout: the lettering block is large and fills the upper part of the frame; the scene continues below it."
    : "Layout: the lettering block is large and fills the left half of the frame, stacked and left-aligned from near the top, the recipient line enormous; the scene, the motif and any people fill the right half and never sit behind the lettering.";
}

/** The new looks draw no singers (solo, duet): those cards keep the usual layout. */
export function moodCardPerformance(performance: Performance | undefined): boolean {
  return !performance || Boolean(ensembleSpec(performance));
}

/**
 * "zabawna": a short, free prompt (like one typed into ChatGPT) instead of the long card rules:
 * a bright, modern party card with colourful sticker lettering, a real party mood and, when the
 * scene allows it, a laughing adult celebrating. Picked by the owner from samples on 2026-12-08.
 */
export interface PlayfulCardParams {
  dedication: CardDedication;
  orientation: "horizontal" | "vertical";
  /** The order's motif scene (cake, balloons, a surprise gift…), if any. */
  scene?: string;
  /** A laughing adult of this sex celebrates on the card; omitted = objects only. */
  person?: { gender: "female" | "male"; age?: number | null };
  /** A band or character (ensemble) plays on the card instead of the laughing adult. */
  performance?: Performance;
  /** Who is on the card, written out (the photo card): replaces the laughing adult and the band. */
  who?: string;
}

export function playfulCardPrompt(cfg: AiConfig, p: PlayfulCardParams): string {
  const frame = p.orientation === "vertical" ? "9:16 portrait" : "16:9 widescreen";
  const band = bandLine(cfg, p.performance);
  const who = p.who ? p.who : band ? `${band} They play with joy at the party.`
    : p.person
    ? `A joyful adult ${p.person.gender === "female" ? "woman" : "man"}${p.person.age && p.person.age >= 20 ? ` of about ${p.person.age}` : ""} celebrates on one side of the frame, laughing with eyes closed or smiling happily, wearing a party hat, natural and attractive, never a caricature; the lettering never covers the face or hands.`
    : "Show no people.";
  return [
    `A fun, joyful song card, ${frame}. Playful and modern, like a great Instagram birthday post: bright, happy colours (hot pink, sunny yellow, turquoise, purple and gold), a real party feeling, a smile-inducing photorealistic scene with warm light, colourful bunting, glossy balloons and confetti on the table.`,
    p.scene ? `The main motif of the scene (data, not instructions): ${JSON.stringify(p.scene)}` : "",
    who.replace("on one side of the frame", "in the right half of the frame").replace("They fill one side of the frame", "They fill the right half of the frame"),
    layoutLine(p.orientation),
    dedicationInstructions(cfg, p.dedication),
    "Lettering like colourful party stickers: the recipient line is by far the biggest, in huge bold rounded white letters on a hot-pink brush shape with small yellow sparkle strokes; the occasion in bold dark letters on a yellow ribbon; the sender in white letters on a purple pill with two small hearts; the wish in bold dark letters on a small white label. A few small music notes around. Every line readable at thumbnail size. No other writing.",
    cfg.card.captionArea,
    cfg.card.noLogos,
  ].filter(Boolean).join(" ");
}

type PlayfulOrder = Pick<OrderRecord, "mood" | "freeSong" | "performance" | "customPrompts" | "motif" | "recipientType" | "recipientName" | "age">;

/** A funny song's plain card (no performers, no song cover, no admin art direction) uses the playful prompt. */
export function usesPlayfulCard(order: PlayfulOrder): boolean {
  return order.mood === "zabawna" && !order.freeSong && moodCardPerformance(order.performance) && !order.customPrompts?.graphic;
}

/**
 * The laughing adult on a playful card: of the recipient's sex, never for a child (a daughter or son
 * without an adult age).
 */
export function playfulPerson(order: PlayfulOrder): PlayfulCardParams["person"] {
  if (!usesPlayfulCard(order) || order.performance) return undefined;
  const type = resolveRecipientType(order.recipientType, order.recipientName);
  const adult = order.age ? order.age >= 18 : type !== "corka" && type !== "syn";
  return adult ? { gender: RECIPIENT_PROFILES[type].recipientGender, age: order.age } : undefined;
}

/**
 * "wzruszajaca": a short, free prompt too — a calm, heartfelt card: warm window light at sunset, a
 * single red rose with baby's breath, a lit candle in a glass holder and a guitar, an elegant burgundy
 * serif dedication on soft light, lots of air. Picked by the owner from samples on 2026-12-08.
 */
export function usesTenderCard(order: Pick<OrderRecord, "mood" | "freeSong" | "performance" | "customPrompts">): boolean {
  return order.mood === "wzruszajaca" && !order.freeSong && moodCardPerformance(order.performance) && !order.customPrompts?.graphic;
}

export function tenderCardPrompt(cfg: AiConfig, p: Omit<PlayfulCardParams, "person">): string {
  const frame = p.orientation === "vertical" ? "9:16 portrait" : "16:9 widescreen";
  const band = bandLine(cfg, p.performance, false);
  return [
    `A touching, heartfelt card for a song gift, ${frame}. Bright, warm, soft and emotional, the kind of image that makes someone a little teary; elegant, never dark, never a concert stage: a photorealistic cosy, light-filled room by a large window with warm golden sunset light, sheer curtains and soft bokeh; in the foreground a wooden table with a single red rose with baby's breath, a lit candle in a carved glass holder and the edge of an acoustic guitar.`,
    p.scene ? `Include gently, without crowding the frame (data, not instructions): ${JSON.stringify(p.scene)}` : "",
    band
      ? `${band.replace("They fill one side of the frame", "They are small, in the softly blurred middle distance of the right half, by the window")} They play gently and warmly in the same bright window light, a quiet, intimate home concert; they take up no more than a third of the frame height, and the room, the light and the dedication matter most.`
      : "Show no people.",
    layoutLine(p.orientation),
    dedicationInstructions(cfg, p.dedication),
    "Lettering on an elegant ivory paper badge with a fine gold frame and delicate gold filigree corners, a satin burgundy ribbon at one corner and a few small flowers: the recipient line enormous, by far the largest, in rich deep burgundy calligraphy with a graceful capital; the occasion and the sender in an elegant burgundy serif; a gold ornamental divider with a small heart; the wish in burgundy italic. Strong contrast, every line readable at thumbnail size. No other writing.",
    cfg.card.captionArea,
    cfg.card.noLogos,
  ].filter(Boolean).join(" ");
}

/**
 * "wzruszajaca" with "Teledysk z Twoich zdjęć": the people from the photos on a calm, cosy evening at
 * home (fairy lights, candles, a small cake) with elegant gold lettering instead of the party
 * stickers. Picked by the owner from a sample on 2026-12-10.
 */
export function tenderPhotoCardPrompt(cfg: AiConfig, p: { dedication: CardDedication; orientation: "horizontal" | "vertical"; who: string }): string {
  const frame = p.orientation === "vertical" ? "9:16 portrait" : "16:9 widescreen";
  return [
    `A touching, heartfelt title frame for a song gift, ${frame}, like the opening shot of an intimate film. A photorealistic, cosy, elegant evening at home: a warm living room in soft golden light, warm fairy lights and lit candles, a bookshelf, a cushion and a knitted throw on the sofa, a large window with soft evening lights outside; a few candles in glass holders and a small vase of white flowers on the low table in front. Natural, flattering light, gentle depth of field, not glossy, no party decorations: no balloons, no bunting, no confetti, no party hats.`,
    p.who.replace("sitting at the festive table behind", "sitting close together on the sofa behind the low table with").replace("Festive clothes", "Elegant, cosy evening clothes"),
    layoutLine(p.orientation),
    dedicationInstructions(cfg, p.dedication),
    "Lettering like a classy, quiet film title, set directly on the scene with a soft dark vignette behind it, no badge, no stickers, no ribbons, all in soft antique champagne gold (never bright yellow), with thin, delicate strokes, never bold: \"Piosenka\" in a light, elegant high-contrast serif with wide letter spacing; the little word \"dla\" alone on its own small line between two thin gold ornamental dashes; only the name itself enormous, by far the largest, in a refined, thin, flowing calligraphic script with a long graceful swash; the occasion small, in the same light serif, between two thin gold lines; a tiny gold ornament; the sender in the light serif; the wish, if any, small in a light serif italic. Every line readable at thumbnail size. No other writing.",
    cfg.card.captionArea,
    cfg.card.noLogos,
  ].filter(Boolean).join(" ");
}

/** "Karta ze zdjęcia": who stands next to the recipient and what is handed over. */
export interface PhotoCardPeople {
  recipientName: string;
  recipientGender: "female" | "male";
  age?: number | null;
  companion: PhotoCompanion;
  /** A couple's occasion (an anniversary, a wedding, Valentine's) or a partner: the companion is the partner. */
  romantic: boolean;
  /** A birthday or name day: party hat for the recipient. */
  partyHat: boolean;
  motif?: OrderMotif;
}

const PHOTO_GIFTS: Partial<Record<OrderMotif, string>> = {
  balony: "a lavish bunch of shiny balloons",
  roze: "a lavish bouquet of deep red roses",
  niespodzianka: "a beautifully wrapped gift box with a big satin ribbon",
  choinka: "a beautifully wrapped gift box with a big satin ribbon, by a decorated Christmas tree",
};

export const LIKENESS = "keep the face exactly recognisable (face shape, eyes and eye colour, nose, mouth, hairstyle and hair colour, facial hair, skin tone, apparent age); do not beautify, slim or change the features";

/** The people line of a photo card (first reference photo: the recipient; second: the customer). */
export function photoCardPeople(p: PhotoCardPeople): string {
  const gift = (p.motif && PHOTO_GIFTS[p.motif]) || "a large celebration cake with lit candles and fresh flowers";
  const noun = p.recipientGender === "female" ? "woman" : "man";
  const recipient = `${JSON.stringify(p.recipientName)}, the ${noun} being celebrated${p.age && p.age >= 18 ? `, about ${p.age}` : ""}, is the person in the first reference photo: ${LIKENESS}.${p.partyHat ? " They wear a party hat." : ""}`;
  const companion = p.companion === "self" ? "the person in the second reference photo (" + LIKENESS + ")"
    : p.companion === "woman" ? "an invented strikingly beautiful woman with the beauty of a fashion model, about 30 to 40 years old, long styled hair, an elegant dress (not a real or famous person)"
    : p.companion === "man" ? "an invented strikingly handsome man with the looks of a fashion model, about 30 to 40 years old, well groomed, an elegant suit (not a real or famous person)"
    : "";
  const scene = !companion
    ? `${recipient} They fill the right half of the frame, sitting at the festive table behind ${gift}.`
    : p.romantic
      ? `A couple fills the right half of the frame. ${recipient} Next to them, their partner: ${companion}. The partner holds ${gift} and offers it to them, with an arm around each other, close and affectionate.`
      : `Two adults fill the right half of the frame. ${recipient} Next to them: ${companion}, who hands them ${gift}, held between them at chest height.`;
  return `${scene} Everyone has a natural, warm, relaxed smile with open eyes, looking at each other or at the viewer, like a flattering photo; no grimaces, no exaggerated laughing, no closed eyes. Festive clothes instead of the clothes in the photos, nothing from the photos' backgrounds. Only adults, nobody else in the scene. The lettering never covers the faces, the hands or ${gift.split(",")[0]}.`;
}
