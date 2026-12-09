import { z } from "zod";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { musicStyleSchema, occasionSchema, photoChoiceSchema, songMoodSchema } from "@/lib/validation/order";
import { ENSEMBLE_MOTIFS, ORDER_MOTIFS, RECIPIENT_TYPES } from "@/types/order";

const optionalPrompt = (max: number) =>
  z.string().trim().max(max, `Prompt może mieć maksymalnie ${max} znaków.`)
    .transform((v) => v || undefined).optional();

/** A film ordered in the admin panel: no payment, no consents to collect. */
export const adminOrderSchema = z
  .object({
    occasionType: occasionSchema.default("urodziny"),
    customOccasion: z.string().trim().max(100).transform((v) => v || undefined).optional(),
    recipientType: z.enum(RECIPIENT_TYPES).optional(),
    recipientName: z
      .string()
      .trim()
      .min(2, "Podaj imię solenizanta (min. 2 znaki).")
      .max(60, "Imię może mieć maksymalnie 60 znaków.")
      .transform(capitalizeName),
    senderName: z.string().trim().max(80, "Dedykacja może mieć maksymalnie 80 znaków.")
      .transform((v) => (v ? capitalizeFirst(v) : undefined)).optional(),
    age: z.number().int().min(1).max(120).nullable().optional(),
    hobbies: z.string().trim().max(400).transform((v) => v || undefined).optional(),
    mood: songMoodSchema.default("wesola"),
    /** The customer's form in the panel: the gift or the singers, chosen exactly as a customer does. */
    motif: z.enum(ORDER_MOTIFS).optional(),
    musicStyle: musicStyleSchema.default("auto"),
    email: z.string().trim().max(160).transform((v) => v || undefined)
      .pipe(z.string().email("Podaj poprawny adres e-mail.").optional()).optional(),
    /** "random" = solo, duet or orchestra drawn per order; the lead singer is the opposite sex of the recipient. */
    performers: z.enum(["random", "none", "solo", "duet", "orchestra"]).default("none"),
    publish: z.boolean().default(false),
    /** Animated "Subskrybuj" button in the 16:9 film; such a film is not posted on Facebook. */
    subscribeButton: z.boolean().default(false),
    /** "Sama piosenka": only the MP3, never published. */
    audioOnly: z.boolean().default(false),
    /** "Teledysk z Twoich zdjęć" in the panel too: such a film is never published. */
    photo: photoChoiceSchema.optional(),
    prompts: z.object({
      graphic: optionalPrompt(800),
      animation: optionalPrompt(500),
      // Kie/Suno accepts a style of up to 1000 characters; leave room for the fixed parts.
      music: optionalPrompt(600),
      lyrics: optionalPrompt(800),
    }).default({}),
  })
  .refine((d) => !d.photo || d.age == null || d.age >= 18, { message: "Karta ze zdjęciem jest tylko dla osób dorosłych.", path: ["photo"] });

export type AdminOrderInput = z.infer<typeof adminOrderSchema>;

/** Performers on the card of a free song: none, singers, or one of the bands (ensembles). */
export const SONG_PERFORMERS = ["none", "solo", "duet", "orchestra", ...ENSEMBLE_MOTIFS] as const;

/** A song without wishes (admin panel only): title, theme and the admin's own prompts. */
export const adminSongSchema = z.object({
  title: z.string().trim().min(2, "Podaj tytuł piosenki.").max(80, "Tytuł może mieć maksymalnie 80 znaków.")
    .transform(capitalizeFirst),
  theme: z.string().trim().min(5, "Opisz, o czym jest piosenka.").max(800, "Temat może mieć maksymalnie 800 znaków."),
  voice: z.enum(["female", "male", "duet"]).default("female"),
  mood: songMoodSchema.default("wesola"),
  performers: z.enum(SONG_PERFORMERS).default("none"),
  publish: z.boolean().default(true),
  prompts: z.object({
    graphic: optionalPrompt(800),
    animation: optionalPrompt(500),
    music: z.string().trim().min(5, "Opisz styl muzyki (np. góralska pieśń, kobiecy chór).").max(600, "Styl muzyki może mieć maksymalnie 600 znaków."),
    lyrics: optionalPrompt(800),
  }),
});

export type AdminSongInput = z.infer<typeof adminSongSchema>;

/** Corrected order data from the admin panel, for producing and sending the film again. */
export const redoOrderSchema = z.object({
  occasionType: occasionSchema,
  customOccasion: z.string().trim().max(100).transform((v) => v || undefined).optional(),
  recipientType: z.enum(RECIPIENT_TYPES, { error: "Wybierz, dla kogo jest piosenka." }),
  recipientName: z.string().trim().min(2, "Podaj imię solenizanta (min. 2 znaki).").max(60).transform(capitalizeName),
  senderName: z.string().trim().max(80).transform((v) => (v ? capitalizeFirst(v) : undefined)).optional(),
  age: z.number().int().min(1).max(120).nullable().optional(),
  hobbies: z.string().trim().max(400).transform((v) => v || undefined).optional(),
  mood: songMoodSchema,
  email: z.string().trim().email("Podaj poprawny adres e-mail.").max(160),
});

export type RedoOrderInput = z.infer<typeof redoOrderSchema>;
