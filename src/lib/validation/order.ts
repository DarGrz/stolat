import { z } from "zod";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

import { ORDER_MOTIFS, PHOTO_COMPANIONS, RECIPIENT_TYPES } from "@/types/order";

/** A face in a photo checked by /api/photo: the upload and which of its faces. */
const photoFaceSchema = z.object({ id: z.string().uuid(), face: z.number().int().min(0).max(11) });

/** "Teledysk z Twoich zdjęć": the recipient's face, who stands next to them, and the consent. */
export const photoChoiceSchema = z.object({
  recipient: photoFaceSchema,
  companion: z.enum(PHOTO_COMPANIONS),
  self: photoFaceSchema.optional(),
  consent: z.literal(true, { error: "Potwierdź, że osoby ze zdjęć zgodziły się na użycie ich wizerunku." }),
}).refine((p) => p.companion !== "self" || p.self, { message: "Dodaj swoje zdjęcie albo wybierz, kto ma być obok na karcie.", path: ["self"] });

export const occasionSchema = z.enum(["urodziny", "imieniny", "custom"]);
export const recipientTypeSchema = z.enum(RECIPIENT_TYPES, { error: "Wybierz, dla kogo jest piosenka." });

export const musicStyleSchema = z.enum([
  "auto",
  "pop",
  "biesiadna",
  "disco_polo",
  "rock",
  "rap",
  "dance",
  "ballada",
  "dziecieca",
]);

export const songMoodSchema = z.enum([
  "wesola",
  "zabawna",
  "wzruszajaca",
  "uroczysta",
]);

/** First page of the visit, sent by the order form (see lib/attribution). */
const entrySchema = z.object({
  search: z.string().max(500).optional(),
  referrer: z.string().max(500).optional(),
  landing: z.string().max(120).optional(),
}).optional().catch(undefined);

export const createOrderSchema = z
  .object({
    entry: entrySchema,
    /** The order form's progress record (lib/form-progress), marked as sent with the order. */
    formId: z.string().uuid().optional().catch(undefined),
    /** The customer accepted marketing cookies (from the cookie banner). */
    marketing: z.boolean().optional().catch(undefined),
    occasionType: occasionSchema.default("custom"),
    recipientType: recipientTypeSchema.optional(),
    motif: z.enum(ORDER_MOTIFS).optional(),
    motifText: z.string().trim().max(200, "Opis motywu może mieć maksymalnie 200 znaków.").transform((v) => v || undefined).optional(),
    customOccasion: z.string().trim().max(100).transform((value) => value || undefined).optional(),
    recipientName: z
      .string()
      .trim()
      .min(2, "Podaj imię solenizanta (min. 2 znaki).")
      .max(60, "Imię solenizanta może mieć maksymalnie 60 znaków.")
      .transform(capitalizeName),
    senderName: z.string().trim().max(80, "Dedykacja może mieć maksymalnie 80 znaków.").transform(capitalizeFirst).optional(),
    age: z
      .union([z.number().int().min(1).max(120), z.null(), z.undefined()])
      .optional(),
    hobbies: z.string().trim().min(1).max(400).optional(),
    musicStyle: musicStyleSchema.default("auto"),
    mood: songMoodSchema.default("wesola"),
    email: z
      .string()
      .trim()
      .email("Podaj poprawny adres e-mail, na który wyślemy piosenkę.")
      .max(160),
    wantsInvoice: z.boolean().default(false),
    invoiceType: z.enum(["b2c", "b2b"]).default("b2c"),
    companyName: z.string().trim().max(160).optional(),
    nip: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "NIP musi składać się z dokładnie 10 cyfr.")
      .optional()
      .or(z.literal("")),
    acceptTerms: z.literal(true, {
      error: "Zaakceptuj regulamin i oświadczenie o treściach cyfrowych.",
    }),
    acceptImmediateDelivery: z.literal(true, {
      error: "Potwierdź zgodę na natychmiastową realizację zamówienia.",
    }),
    /** Only with the optional consent to publish (allowPublicDistribution). */
    facebookConsentVersion: z.literal(FACEBOOK_CONSENT_VERSION).optional(),
    allowPublicDistribution: z.boolean().default(false),
    /** Paid extra: the song also plays on the "Koncert Życzeń" live stream. */
    concert: z.boolean().default(false),
    /** Optional consent to e-mails about news and offers (not the payment reminders). */
    marketingEmails: z.boolean().default(false),
    /** Paid extra "Karta ze zdjęcia": the recipient's face (and the customer's, or an invented person) on the card. */
    photo: photoChoiceSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.allowPublicDistribution && data.facebookConsentVersion !== FACEBOOK_CONSENT_VERSION) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["facebookConsentVersion"], message: "Odśwież stronę i zaznacz ponownie zgodę na udostępnienie teledysku." });
    }
    if (data.concert && !data.allowPublicDistribution) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["concert"], message: "Koncert Życzeń wymaga zgody na udostępnienie teledysku na naszym kanale YouTube." });
    }
    if (data.photo && data.age != null && data.age < 18) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["photo"], message: "Karta ze zdjęciem jest tylko dla osób dorosłych." });
    }
    if (data.motifText && (/@|https?:|www\./i.test(data.motifText) || /(\d[\s-]?){7,}/.test(data.motifText))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["motifText"], message: "W opisie motywu nie podawaj e-maila, linku ani numeru telefonu." });
    }
    if (data.motif === "wlasny" && (!data.motifText || data.motifText.length < 3)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["motifText"], message: "Opisz, co ma być na teledysku (min. 3 znaki)." });
    }
    if (data.occasionType === "custom" && data.customOccasion && data.customOccasion.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customOccasion"],
        message: "Wpisz nazwę własnej okazji (np. rocznica ślubu).",
      });
    }
    if (data.wantsInvoice && data.invoiceType === "b2b") {
      if (!data.nip || !/^\d{10}$/.test(data.nip)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nip"],
          message: "Dla faktury firmowej B2B podaj 10-cyfrowy NIP.",
        });
      }
      if (!data.companyName || data.companyName.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["companyName"],
          message: "Podaj nazwę firmy do faktury.",
        });
      }
    }
  });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
