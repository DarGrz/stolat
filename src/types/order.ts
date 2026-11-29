export type OccasionType = "urodziny" | "imieniny" | "custom";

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

export interface OrderRecord {
  id: string;
  tokenHash: string;
  occasionType: OccasionType;
  customOccasion?: string;
  recipientName: string;
  senderName?: string;
  age?: number | null;
  hobbies?: string;
  musicStyle: MusicStyle;
  mood: SongMood;
  email: string;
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
  lyricsResult?: {
    provider: "gemini" | "mock";
    title: string;
    lyrics: string;
    musicPrompt: string;
    animationPrompt: string;
    mood: string;
    shortsHooks?: string[];
  };
  musicJob?: {
    provider: "mock" | "suno" | "kie" | "lyria";
    providerJobId: string;
    status: string;
    audioUrl?: string;
    licenseVersion: string;
  };
  youtubeResult?: {
    status: "not_configured" | "uploaded" | "failed";
    videoId?: string;
    url?: string;
    privacyStatus?: "private" | "unlisted" | "public";
    error?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface DemoSong {
  id: string;
  slug: string;
  title: string;
  occasionLabel: string;
  subtitle: string;
  image: string;
  durationLabel: string;
  recipientName: string;
  lyricsPreview: string[];
}
