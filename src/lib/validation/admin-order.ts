import { z } from "zod";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { occasionSchema, songMoodSchema } from "@/lib/validation/order";
import { RECIPIENT_TYPES } from "@/types/order";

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
    email: z.string().trim().max(160).transform((v) => v || undefined)
      .pipe(z.string().email("Podaj poprawny adres e-mail.").optional()).optional(),
    /** "random" = solo, duet or orchestra drawn per order; the lead singer is the opposite sex of the recipient. */
    performers: z.enum(["random", "none", "solo", "duet", "orchestra"]).default("random"),
    publish: z.boolean().default(false),
    /** Animated "Subskrybuj" button in the 16:9 film; such a film is not posted on Facebook. */
    subscribeButton: z.boolean().default(false),
    prompts: z.object({
      graphic: optionalPrompt(800),
      animation: optionalPrompt(500),
      // Kie/Suno accepts a style of up to 1000 characters; leave room for the fixed parts.
      music: optionalPrompt(600),
      lyrics: optionalPrompt(800),
    }).default({}),
  });

export type AdminOrderInput = z.infer<typeof adminOrderSchema>;
