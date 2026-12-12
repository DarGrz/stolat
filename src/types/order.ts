import type { SceneRole } from "@/workflows/production/timeline";
export type OccasionType = "urodziny" | "imieniny" | "custom";

export const RECIPIENT_TYPES = [
  "partnerka",
  "partner",
  "mama",
  "tata",
  "babcia",
  "dziadek",
  "przyjaciolka",
  "przyjaciel",
  "corka",
  "syn",
  "siostra",
  "brat",
  "zona",
  "maz",
] as const;
export type RecipientType = (typeof RECIPIENT_TYPES)[number];

/** Main motif of the card chosen in the order form: an object, a person, or the customer's own idea. */
/** "Muzycy": bands and characters on the card (no lip-sync). Described in src/lib/ensembles.ts. */
/** Offered in the form only in December (Warsaw time), free: a Christmas tree, Santa Claus and the Three Kings. */
export const CHRISTMAS_MOTIFS = ["choinka", "mikolaj", "trzej_krolowie"] as const;
export const ENSEMBLE_MOTIFS = ["orkiestra_deta", "orkiestra_gornicza", "gorale", "folk", "akordeon", "kot", "lata80", "lata60", "mikolaj", "trzej_krolowie"] as const;
export type Ensemble = (typeof ENSEMBLE_MOTIFS)[number];
export const ORDER_MOTIFS = ["tort", "balony", "roze", "niespodzianka", "choinka", "mezczyzna", "kobieta", "duet", "zespol", ...ENSEMBLE_MOTIFS, "wlasny"] as const;
export type OrderMotif = (typeof ORDER_MOTIFS)[number];

export interface CustomPrompts {
  graphic?: string;
  animation?: string;
  music?: string;
  lyrics?: string;
}

export interface Performance {
  kind: "solo" | "duet" | "orchestra";
  lead: "male" | "female";
  /** Musicians chosen under "Muzycy": their own look and arrangement, no lip-sync. */
  ensemble?: Ensemble;
  /** Set while producing (never stored): what the singers hold and the setting, by occasion (occasion-props.ts). */
  props?: { female: string; male: string; scenery: string };
}

export type MusicStyle =
  | "auto"
  | "pop"
  | "biesiadna"
  | "disco_polo"
  | "rock"
  | "rap"
  | "dance"
  | "ballada"
  | "dziecieca";

export type SongMood = "wesola" | "zabawna" | "wzruszajaca" | "uroczysta";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type FulfillmentStatus =
  | "awaiting_payment"
  | "queued"
  | "generating_lyrics"
  | "generating_assets"
  | "rendering"
  | "completed"
  | "partially_completed"
  | "failed"
  | "cancelled";

export type InvoiceStatus = "pending" | "issued" | "failed" | "corrected";

export type PublicationStatus =
  | "pending"
  | "review"
  | "scheduled"
  | "uploading"
  | "processing"
  | "published"
  | "failed"
  | "blocked"
  | "removed";

export type JobStatus = "pending" | "running" | "retrying" | "completed" | "failed" | "cancelled";

/** Who stands next to the recipient on a photo card. */
export const PHOTO_COMPANIONS = ["none", "self", "woman", "man"] as const;
export type PhotoCompanion = (typeof PHOTO_COMPANIONS)[number];
/** Who stands next to the recipient, as the admin panel says it. */
export const COMPANION_LABELS: Record<PhotoCompanion, string> = { none: "nikt (tylko jubilat)", self: "zamawiający (własne zdjęcie)", woman: "piękna kobieta (AI)", man: "przystojny mężczyzna (AI)" };

/** "Karta ze zdjęcia": the faces cut from the customer's photos (private storage, deleted later). */
export interface OrderPhoto {
  /** Storage path of the recipient's face. */
  recipient?: string;
  /** Next to the recipient: the customer (their own photo), an invented woman or man, or nobody. */
  companion: PhotoCompanion;
  /** Storage path of the customer's face (companion "self"). */
  self?: string;
  /** The customer confirmed the people in the photos agreed to it (and that there are no children). */
  consentAt: string;
  /** Card attempts before payment (the order page), so a failing card is not retried forever. */
  cardAttempts?: number;
  /** The photos were deleted (10 days after delivery, or with an unpaid order). */
  deletedAt?: string;
}

/** Country evidence and VAT of an order (see src/lib/market). Null = unknown, never PL by default. */
export interface OrderMarket {
  ipCountry?: string | null;
  ipCountrySource?: string | null;
  campaignCountry?: string | null;
  cardCountry?: string | null;
  billingCountry?: string | null;
  paymentCountry?: string | null;
  paymentProvider?: "stripe" | "payu" | null;
  paymentMethod?: string | null;
  paidAt?: string | null;
  customerCountry?: string | null;
  verificationStatus?: import("@/lib/market/country").VerificationStatus | null;
  evidence?: Record<string, unknown> | null;
  detectedAt?: string | null;
  vatCountry?: string | null;
  vatRate?: number | null;
  vatAmount?: number | null;
  netAmount?: number | null;
  grossAmount?: number | null;
  taxScheme?: "PL" | "OSS" | null;
  vatRecordedAt?: string | null;
}

export interface OrderRecord {
  id: string;
  tokenHash: string;
  occasionType: OccasionType;
  recipientType?: RecipientType;
  customOccasion?: string;
  recipientName: string;
  senderName?: string;
  age?: number | null;
  hobbies?: string;
  musicStyle: MusicStyle;
  mood: SongMood;
  email: string;
  /** The form's address when it was corrected later (email is then the corrected one). */
  emailOriginal?: string;
  /** Every change of the address after the order: by the customer (order page) or an admin. */
  emailChanges?: Array<{ at: string; from: string; to: string; by: "klient" | string }>;
  /** The payer's e-mail from the payment (card, Google/Apple Pay; not BLIK), when Stripe knows it. */
  payerEmail?: string;
  /** Our e-mail to this address bounced (mail provider's webhook). */
  emailBounce?: { at: string; reason?: string };
  wantsInvoice: boolean;
  invoiceType?: "b2c" | "b2b";
  companyName?: string;
  nip?: string;
  amountGrosze: number;
  currency: "PLN";
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  invoiceStatus: InvoiceStatus;
  allowPublicDistribution: boolean;
  termsVersion: string;
  facebookConsentVersion?: string;
  /** When the customer agreed to e-mails about news and offers (checkbox in the form); none: no consent. */
  marketingEmailsAt?: string;
  performance?: Performance;
  /** Who placed the order: IP and device at checkout, and where they came from (admin panel only). */
  visitor?: import("@/lib/attribution").Visitor;
  /**
   * Country of the order and VAT recorded at payment (own columns of `orders`, written in
   * separate updates; never saved with the order itself). Empty for orders before 0020.
   */
  market?: OrderMarket;
  /**
   * Song made before payment (the customer hears the first 30 s on the order page and in the
   * payment reminder): when it was started, or why not. The song itself is in lyricsResult and
   * musicJob, the clip in assets.audioPreview.
   */
  songPreview?: {
    startedAt?: string; skipped?: string; failedAt?: string; error?: string; attempts?: number;
    /** What the customer did with the clip (for the funnel): first play, most seconds heard, first tap on the pay button. */
    playedAt?: string; heardSeconds?: number; payClickedAt?: string;
    /**
     * Both variants of the song as clips: "Wersja 1" is musicJob.tracks[versions[0]] (the one picked
     * automatically, clip in assets.audioPreview), "Wersja 2" tracks[versions[1]] (assets.audioPreviewAlt).
     */
    versions?: [number, number];
    /** First play of the second version, and the version the customer chose last (its track goes into the film). */
    altPlayedAt?: string; chosenVersion?: 1 | 2;
    /** Failed tries of the card made before payment (assets.previewCard). */
    cardAttempts?: number;
  };
  /**
   * The name from the names table at checkout: "dla kogo" for the card and the form the song
   * addresses. Missing for names outside the table (they are used as typed).
   */
  nameForms?: { genitive: string; vocative: string };
  /**
   * The admin corrected the order and produced the film again: the customer gets the new film
   * with an apology, without our ad graphic or "Subskrybuj" button.
   */
  redo?: { at: string; count: number };
  /** When the last "your song is waiting" e-mail for an unfinished payment was sent. */
  paymentReminderAt?: string;
  /** How many of those e-mails were sent (up to 3; missing with paymentReminderAt set = 1). */
  paymentReminders?: number;
  /** An unpaid order switched off 48 h after it was placed (song and clip deleted). */
  expiredAt?: string;
  /** What the customer chose to be the main motif of the card and film. */
  motif?: { kind: OrderMotif; text?: string };
  /** Created in the admin panel without payment (demo / promo film). */
  createdByAdmin?: boolean;
  /** Paid "Koncert Życzeń" extra: the film goes into the live stream's queue. */
  concert?: boolean;
  /**
   * "form": the default card that looks like the order form's preview (src/lib/form-card): a light
   * photo with our own lettering. Every customer order from 2026-12-11; panel films keep the mood styles.
   */
  cardLook?: "form";
  /** Paid "Karta ze zdjęcia" extra (lib/photo-card): the recipient's face on the card; never published. */
  photo?: OrderPhoto;
  /** Admin films: animated "Subskrybuj" button in the 16:9 film (and no Facebook posting). */
  subscribeButton?: boolean;
  /** Admin "Sama piosenka": only the song is made (lyrics and music), delivered as an MP3; no card, film or e-mail. */
  audioOnly?: boolean;
  /** AI configuration version this order is produced with (snapshot at production start). */
  aiConfig?: { id: string; version: number };
  /** Dedication lines inflected once in text ("dla Grześka"), printed and checked exactly. */
  cardLines?: { recipient: string; occasion?: string; sender?: string };
  /** Pictures chosen from the verses (one per half verse), for the lyric scenes. */
  lyricImages?: string[];
  /** Moderation before publishing: "" = clean, text = why the film is not published. */
  publishHold?: string;
  /** When the admin took the film off YouTube, Facebook and Instagram (publishing is off from then on). */
  unpublishedAt?: string;
  /** When the media files were deleted (10 days after delivery). */
  assetsPurgedAt?: string;
  /** Why generated cards were rejected by the text check (latest 20), for tuning the prompts. */
  graphicRejections?: Array<{ orientation: "horizontal" | "vertical"; performers: boolean; attempt: number; reason: string; at: string }>;
  /**
   * A song without wishes made in the admin panel (e.g. a highlander song): no recipient,
   * the card shows the title and the band "Sto Lat Ci". Production waits after the lyrics and
   * the music until the admin approves them (approvedAt), before any picture or video is made.
   */
  freeSong?: FreeSong;
  /** Admin-only creative direction; empty fields use the default prompts. */
  customPrompts?: CustomPrompts;
  lyricsResult?: {
    provider: "openai" | "gemini" | "mock";
    title: string;
    lyrics: string;
    musicPrompt: string;
    animationPrompt: string;
    scenePrompts?: string[];
    mood: string;
    shortsHooks?: string[];
    promptVersion?: string;
    seed?: string;
    validation?: {
      ok: boolean;
      errors: string[];
      similarityScore: number;
      attempts: number;
    };
  };
  musicJob?: {
    provider: "mock" | "suno" | "kie" | "sunoapi" | "musicapi" | "lyria";
    providerJobId: string;
    status: string;
    audioUrl?: string;
    licenseVersion: string;
    selectedTrackIndex?: number;
    tracks?: Array<{
      providerTrackId: string;
      audioUrl: string;
      durationSeconds?: number;
      /** Seconds until the first sung word (Kie timestamped lyrics). */
      vocalStartSeconds?: number;
      alignedWords?: TimedWord[];
      qc: {
        ok: boolean;
        score: number;
        warnings: string[];
      };
    }>;
  };
  productionState?:
    | "paid"
    | "queued"
    | "lyrics_generating"
    | "lyrics_ready"
    | "audio_generating"
    | "audio_review"
    | "video_rendering"
    | "video_review"
    | "youtube_uploading"
    | "youtube_processing"
    | "published"
    | "email_sending"
    | "completed"
    | "failed"
    | "consent_required"
    | "cancelled"
    | "email_failed";
  emailSentAt?: string;
  lastError?: string;
  /** Raw order access token, AES-GCM encrypted — needed to put the order link in e-mails. */
  accessTokenEnc?: string;
  /** Storage paths ("bucket/object") of generated production assets. */
  assets?: {
    scenes?: string[];
    card16x9?: string;
    sourceAudio?: string;
    baseImage?: string;
    titleOverlay?: string;
    /** 9:16 graphic, 5 s clip and the finished YouTube Short. */
    verticalImage?: string;
    verticalClip?: string;
    short9x16?: string;
    audioPreview?: string;
    /** The 30 s clip of the song's second variant (songPreview.versions). */
    audioPreviewAlt?: string;
    /** "Karta ze zdjęcia": the 16:9 card with the recipient's face, made before payment (shown on the order page). */
    photoCard?: string;
    /**
     * The customer's own 16:9 card (no photo), made before payment and shown still on the order
     * page instead of the demo film; production uses it as the film's card.
     */
    previewCard?: string;
    /** That card failed text checks with the performers and was made without them. */
    previewCardWithoutPerformers?: boolean;
    /** false when the graphic is text-free and the worker must draw the name (older orders). */
    textInGraphic?: boolean;
    /** The card failed text checks with performers and was made without them. */
    withoutPerformers16x9?: boolean;
    withoutPerformers9x16?: boolean;
    /** Text-free story scenes shown during verses (camera motion added by the worker). */
    story16x9?: Array<{ role: SceneRole; path: string }>;
    story9x16?: Array<{ role: SceneRole; path: string }>;
    /** Singing clips of one chorus with the lips following the song (films with singers). */
    lipSync?: string[];
    /** The singing clips could not be made (lettering kept changing): the film uses the card. */
    lipSyncFailed?: boolean;
    video16x9?: string;
    mp3?: string;
  };
  pipelineAttempts?: number;
  /** Production cost log per provider (USD), with token / credit / second counts. */
  costs?: {
    items: Array<{
      step: string;
      provider: "openai" | "gemini" | "kie" | "sunoapi" | "musicapi" | "youtube";
      model?: string;
      inputTokens?: number;
      outputTokens?: number;
      credits?: number;
      seconds?: number;
      usd: number;
      at: string;
    }>;
    totalUsd: number;
  };
  /** Provider job ids for traceability (Kie task, video interaction, YouTube video). */
  jobIds?: Record<string, string>;
  youtubeResult?: {
    status: "not_configured" | "uploaded" | "failed";
    videoId?: string;
    url?: string;
    privacyStatus?: "private" | "unlisted" | "public";
    error?: string;
    attemptedAt?: string;
    attempts?: number;
  };
  youtubeShortResult?: {
    status: "uploaded" | "failed";
    videoId?: string;
    url?: string;
    error?: string;
    attemptedAt?: string;
    /** Our comment under the Short (admin films only); pinning it has no API, it is done in YouTube Studio. */
    commentId?: string;
    commentError?: string;
    /** When the admin set the full film as the Short's "related video" in YouTube Studio (no API for it). */
    relatedLinkedAt?: string;
  };
  createdAt: string;
  updatedAt: string;
}

/** The band every free song is credited to. */
export const SONG_BAND = "Sto Lat Ci";

export interface FreeSong {
  title: string;
  /** What the song is about (lyrics and, without a graphic prompt, the card scene). */
  theme: string;
  /** Who sings; a choir or a band is described in the music style. */
  voice: "female" | "male" | "duet";
  approvedAt?: string;
  /** A "song of the day" (Piosenki dnia): made without approval, published at its time. */
  daily?: DailySongInfo;
}

export interface DailySongInfo {
  /** Day (Warsaw, YYYY-MM-DD) and slot ("07:30") it belongs to. */
  date: string;
  slot: string;
  /** When the film may go out (ISO): YouTube waits until then, Facebook, Instagram and TikTok follow it. */
  publishAt: string;
  topicId: string;
  /** The simple advice from the song, for the descriptions. */
  tip?: string;
  /** Pictures in the film (1 by default): each shows its own stretch of the lyrics. */
  images?: number;
}

export interface TimedWord {
  word: string;
  startS: number;
  endS: number;
}

export interface DemoSong {
  id: string;
  slug: string;
  title: string;
  occasionLabel: string;
  subtitle: string;
  image: string;
  audioUrl?: string;
  videoUrl?: string;
  durationLabel: string;
  recipientName: string;
  lyricsPreview: string[];
}
