import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { OrderMarket, OrderRecord } from "@/types/order";

const globalForStore = globalThis as unknown as {
  __stolatciOrders?: Map<string, OrderRecord>;
  __stolatciWebhookIds?: Set<string>;
};

const ordersMap = globalForStore.__stolatciOrders ?? new Map<string, OrderRecord>();
const webhookIds = globalForStore.__stolatciWebhookIds ?? new Set<string>();

if (process.env.NODE_ENV !== "production") {
  globalForStore.__stolatciOrders = ordersMap;
  globalForStore.__stolatciWebhookIds = webhookIds;
}

type DbOrderRow = {
  id: string;
  token_hash: string;
  occasion_type: OrderRecord["occasionType"];
  custom_occasion: string | null;
  recipient_name: string;
  sender_name?: string | null;
  age: number | null;
  hobbies: string | null;
  music_style: OrderRecord["musicStyle"];
  mood: OrderRecord["mood"];
  email: string;
  amount_grosze: number;
  currency: "PLN";
  payment_status: OrderRecord["paymentStatus"];
  fulfillment_status: OrderRecord["fulfillmentStatus"];
  invoice_status: OrderRecord["invoiceStatus"];
  allow_public_distribution: boolean;
  terms_version: string;
  facebook_consent_version: string | null;
  created_at: string;
  updated_at: string;
} & MarketColumns;

/** Country and VAT columns of `orders` (migration 0020); absent on databases without it. */
type MarketColumns = {
  ip_country?: string | null;
  ip_country_source?: string | null;
  campaign_country?: string | null;
  card_country?: string | null;
  billing_country?: string | null;
  payment_country?: string | null;
  payment_provider?: OrderMarket["paymentProvider"];
  payment_method?: string | null;
  paid_at?: string | null;
  customer_country?: string | null;
  country_verification_status?: OrderMarket["verificationStatus"];
  country_evidence?: Record<string, unknown> | null;
  country_detected_at?: string | null;
  vat_country?: string | null;
  vat_rate?: number | string | null;
  vat_amount?: number | null;
  net_amount?: number | null;
  gross_amount?: number | null;
  tax_scheme?: OrderMarket["taxScheme"];
  vat_recorded_at?: string | null;
  // E-mail after the order (migration 0021): never in the upsert below, so a production save cannot undo it.
  email_corrected?: string | null;
  email_changes?: OrderRecord["emailChanges"] | null;
  payer_email?: string | null;
  email_bounced_at?: string | null;
  email_bounce_reason?: string | null;
};

/** The order's market from its row; undefined for old rows and databases without 0020. */
export function marketFromRow(row: MarketColumns): OrderMarket | undefined {
  if (!("customer_country" in row) && !("ip_country" in row)) return undefined;
  return {
    ipCountry: row.ip_country ?? null,
    ipCountrySource: row.ip_country_source ?? null,
    campaignCountry: row.campaign_country ?? null,
    cardCountry: row.card_country ?? null,
    billingCountry: row.billing_country ?? null,
    paymentCountry: row.payment_country ?? null,
    paymentProvider: row.payment_provider ?? null,
    paymentMethod: row.payment_method ?? null,
    paidAt: row.paid_at ?? null,
    customerCountry: row.customer_country ?? null,
    verificationStatus: row.country_verification_status ?? null,
    evidence: row.country_evidence ?? null,
    detectedAt: row.country_detected_at ?? null,
    vatCountry: row.vat_country ?? null,
    // numeric comes back as a string from PostgREST.
    vatRate: row.vat_rate == null ? null : Number(row.vat_rate),
    vatAmount: row.vat_amount ?? null,
    netAmount: row.net_amount ?? null,
    grossAmount: row.gross_amount ?? null,
    taxScheme: row.tax_scheme ?? null,
    vatRecordedAt: row.vat_recorded_at ?? null,
  };
}

type DbProductionRow = {
  order_id: string;
  state: OrderRecord["productionState"] | null;
  title: string | null;
  lyrics: string | null;
  youtube_video_id: string | null;
  youtube_url: string | null;
  last_error: string | null;
  parameters_json: {
    lyricsResult?: OrderRecord["lyricsResult"];
    musicJob?: OrderRecord["musicJob"];
    youtubeResult?: OrderRecord["youtubeResult"];
    emailSentAt?: string;
    accessTokenEnc?: string;
    recipientType?: OrderRecord["recipientType"];
    performance?: OrderRecord["performance"];
    createdByAdmin?: boolean;
    concert?: boolean;
    cardLook?: OrderRecord["cardLook"];
    photo?: OrderRecord["photo"];
    subscribeButton?: boolean;
    audioOnly?: boolean;
    aiConfig?: OrderRecord["aiConfig"];
    cardLines?: OrderRecord["cardLines"];
    lyricImages?: OrderRecord["lyricImages"];
    assetsPurgedAt?: string;
    publishHold?: string;
    unpublishedAt?: string;
    graphicRejections?: OrderRecord["graphicRejections"];
    customPrompts?: OrderRecord["customPrompts"];
    freeSong?: OrderRecord["freeSong"];
    assets?: OrderRecord["assets"];
    costs?: OrderRecord["costs"];
    jobIds?: OrderRecord["jobIds"];
    youtubeShortResult?: OrderRecord["youtubeShortResult"];
    pipelineAttempts?: number;
    visitor?: OrderRecord["visitor"];
    nameForms?: OrderRecord["nameForms"];
    redo?: OrderRecord["redo"];
    paymentReminderAt?: string;
    paymentReminders?: number;
    marketingEmailsAt?: string;
    expiredAt?: string;
    songPreview?: OrderRecord["songPreview"];
    motif?: OrderRecord["motif"];
  } | null;
};

function mapRowToOrder(row: DbOrderRow, prod?: DbProductionRow | null): OrderRecord {
  const extra = prod?.parameters_json || {};
  return {
    id: row.id,
    tokenHash: row.token_hash,
    occasionType: row.occasion_type,
    customOccasion: row.custom_occasion ?? undefined,
    recipientName: row.recipient_name,
    senderName: row.sender_name ?? undefined,
    age: row.age,
    hobbies: row.hobbies ?? undefined,
    musicStyle: row.music_style,
    mood: row.mood,
    // A corrected address (order page or panel) wins over the one from the form.
    email: row.email_corrected || row.email,
    emailOriginal: row.email_corrected && row.email_corrected !== row.email ? row.email : undefined,
    emailChanges: row.email_changes ?? undefined,
    payerEmail: row.payer_email ?? undefined,
    emailBounce: row.email_bounced_at ? { at: row.email_bounced_at, reason: row.email_bounce_reason ?? undefined } : undefined,
    wantsInvoice: false,
    amountGrosze: row.amount_grosze,
    currency: row.currency,
    paymentStatus: row.payment_status,
    fulfillmentStatus: row.fulfillment_status,
    invoiceStatus: row.invoice_status,
    allowPublicDistribution: row.allow_public_distribution,
    termsVersion: row.terms_version,
    facebookConsentVersion: row.facebook_consent_version ?? undefined,
    lyricsResult: extra.lyricsResult,
    musicJob: extra.musicJob,
    youtubeResult: extra.youtubeResult,
    productionState: prod?.state ?? undefined,
    emailSentAt: extra.emailSentAt,
    accessTokenEnc: extra.accessTokenEnc,
    recipientType: extra.recipientType,
    performance: extra.performance,
    createdByAdmin: extra.createdByAdmin,
    concert: extra.concert,
    cardLook: extra.cardLook,
    photo: extra.photo,
    subscribeButton: extra.subscribeButton,
    audioOnly: extra.audioOnly,
    aiConfig: extra.aiConfig,
    cardLines: extra.cardLines,
    lyricImages: extra.lyricImages,
    assetsPurgedAt: extra.assetsPurgedAt,
    publishHold: extra.publishHold,
    unpublishedAt: extra.unpublishedAt,
    graphicRejections: extra.graphicRejections,
    customPrompts: extra.customPrompts,
    freeSong: extra.freeSong,
    assets: extra.assets,
    costs: extra.costs,
    jobIds: extra.jobIds,
    youtubeShortResult: extra.youtubeShortResult,
    pipelineAttempts: extra.pipelineAttempts,
    visitor: extra.visitor,
    nameForms: extra.nameForms,
    redo: extra.redo,
    paymentReminderAt: extra.paymentReminderAt,
    marketingEmailsAt: extra.marketingEmailsAt,
    paymentReminders: extra.paymentReminders,
    expiredAt: extra.expiredAt,
    songPreview: extra.songPreview,
    motif: extra.motif,
    market: marketFromRow(row),
    lastError: prod?.last_error ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** The order's `productions` row (state, lyrics and the production details as JSON). */
function productionRow(order: OrderRecord) {
  return {
    order_id: order.id,
    prompt_version: order.lyricsResult?.promptVersion || "v2-folkpop",
    seed: order.lyricsResult?.seed || order.id.slice(0, 16),
    title: order.lyricsResult?.title ?? null,
    lyrics: order.lyricsResult?.lyrics ?? null,
    theme: null,
    rhyme_scheme: null,
    syllables: null,
    validation_json: order.lyricsResult?.validation ?? null,
    state: order.productionState || (order.paymentStatus === "paid" ? "paid" : "queued"),
    youtube_video_id: order.youtubeResult?.videoId ?? null,
    youtube_url: order.youtubeResult?.url ?? null,
    last_error: order.lastError ?? null,
    parameters_json: {
      lyricsResult: order.lyricsResult,
      musicJob: order.musicJob,
      youtubeResult: order.youtubeResult,
      emailSentAt: order.emailSentAt,
      accessTokenEnc: order.accessTokenEnc,
      recipientType: order.recipientType,
      performance: order.performance,
      createdByAdmin: order.createdByAdmin,
      concert: order.concert,
      cardLook: order.cardLook,
      photo: order.photo,
      subscribeButton: order.subscribeButton,
      audioOnly: order.audioOnly,
      aiConfig: order.aiConfig,
      cardLines: order.cardLines,
      lyricImages: order.lyricImages,
      assetsPurgedAt: order.assetsPurgedAt,
      publishHold: order.publishHold,
      unpublishedAt: order.unpublishedAt,
      graphicRejections: order.graphicRejections,
      customPrompts: order.customPrompts,
      freeSong: order.freeSong,
      assets: order.assets,
      costs: order.costs,
      jobIds: order.jobIds,
      youtubeShortResult: order.youtubeShortResult,
      pipelineAttempts: order.pipelineAttempts,
      visitor: order.visitor,
      nameForms: order.nameForms,
      redo: order.redo,
      paymentReminderAt: order.paymentReminderAt,
      paymentReminders: order.paymentReminders,
      marketingEmailsAt: order.marketingEmailsAt,
      expiredAt: order.expiredAt,
      songPreview: order.songPreview,
      motif: order.motif,
    },
    updated_at: order.updatedAt,
  };
}

/**
 * Persists an order. Throws when the `orders` row cannot be written, so callers
 * never continue (e.g. redirect to payment) with an order that only lives in memory.
 */
async function persistToSupabase(order: OrderRecord): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Supabase is not configured — cannot persist orders in production.");
    }
    return;
  }

  {
    const orderPayload: Record<string, unknown> = {
      id: order.id,
      token_hash: order.tokenHash,
      occasion_type: order.occasionType,
      custom_occasion: order.customOccasion ?? null,
      recipient_name: order.recipientName,
      sender_name: order.senderName ?? null,
      age: order.age ?? null,
      hobbies: order.hobbies ?? null,
      music_style: order.musicStyle,
      mood: order.mood,
      email: order.email,
      amount_grosze: order.amountGrosze,
      currency: order.currency,
      payment_status: order.paymentStatus,
      fulfillment_status: order.fulfillmentStatus,
      invoice_status: order.invoiceStatus,
      allow_public_distribution: order.allowPublicDistribution,
      terms_version: order.termsVersion,
      facebook_consent_version: order.facebookConsentVersion ?? null,
      updated_at: order.updatedAt,
    };

    const { error: orderErr } = await supabase
      .from("orders")
      .upsert(orderPayload, { onConflict: "token_hash" });

    if (orderErr) {
      console.error("[orderStore] Supabase orders upsert error:", orderErr.message);
      throw new Error(`Order persist failed: ${orderErr.message}`);
    }

    if (
      order.lyricsResult ||
      order.musicJob ||
      order.youtubeResult ||
      order.productionState ||
      order.emailSentAt ||
      order.lastError ||
      order.accessTokenEnc
    ) {
      const { error: prodErr } = await supabase.from("productions").upsert(
        productionRow(order),
        { onConflict: "order_id" }
      );
      if (prodErr) {
        if (order.performance) {
          console.error("[orderStore] Supabase production upsert error:", prodErr.message);
          throw new Error(`Production persist failed: ${prodErr.message}`);
        }
        console.warn("[orderStore] Supabase productions upsert skipped:", prodErr.message);
      }
    }
  }
}

export const orderStore = {
  save(order: OrderRecord): OrderRecord {
    ordersMap.set(order.tokenHash, order);
    persistToSupabase(order).catch((err) =>
      console.error("[orderStore] Background persist failed:", err)
    );
    return order;
  },

  async saveAsync(order: OrderRecord): Promise<OrderRecord> {
    ordersMap.set(order.tokenHash, order);
    await persistToSupabase(order);
    return order;
  },

  /**
   * Saves only the production details of an UNPAID order (the song preview), and only while
   * its production is still "queued": never over a payment or a production that started
   * meanwhile. Returns false when nothing was written.
   */
  async savePreviewAsync(order: OrderRecord): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (order.paymentStatus !== "pending") return false;
      ordersMap.set(order.tokenHash, order);
      return true;
    }
    const { data, error } = await supabase.from("productions")
      .update(productionRow({ ...order, productionState: "queued" }))
      .eq("order_id", order.id)
      .eq("state", "queued")
      .select("order_id");
    if (error) throw new Error(`Nie udało się zapisać fragmentu piosenki: ${error.message}`);
    return (data ?? []).length > 0;
  },

  /**
   * The consent to publish the film, given or taken back on the order page under the clip: only
   * while the order is unpaid (after payment the production already knows whether to publish).
   * Returns false when nothing was written.
   */
  async setPublicConsentAsync(order: OrderRecord, allow: boolean, version: string): Promise<boolean> {
    const updated: OrderRecord = { ...order, allowPublicDistribution: allow, facebookConsentVersion: allow ? version : undefined, updatedAt: new Date().toISOString() };
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (order.paymentStatus !== "pending") return false;
      ordersMap.set(order.tokenHash, updated);
      return true;
    }
    const { data, error } = await supabase.from("orders")
      .update({ allow_public_distribution: allow, facebook_consent_version: updated.facebookConsentVersion ?? null, updated_at: updated.updatedAt })
      .eq("id", order.id).eq("payment_status", "pending").select("id");
    if (error) throw new Error(`Nie udało się zapisać zgody: ${error.message}`);
    if ((data ?? []).length) ordersMap.set(order.tokenHash, updated);
    return (data ?? []).length > 0;
  },

  /**
   * Switches off an unpaid order (48 h old): production "cancelled" without the song, the order
   * "cancelled" while still unpaid. Never over a payment or a production that started meanwhile.
   * Returns false when nothing was changed.
   */
  async expireUnpaidAsync(order: OrderRecord): Promise<boolean> {
    const expired: OrderRecord = {
      ...order,
      musicJob: undefined,
      assets: order.assets ? { ...order.assets, audioPreview: undefined, audioPreviewAlt: undefined, photoCard: undefined, previewCard: undefined } : undefined,
      photo: order.photo ? { ...order.photo, recipient: undefined, self: undefined, deletedAt: new Date().toISOString() } : undefined,
      expiredAt: new Date().toISOString(),
      fulfillmentStatus: "cancelled",
      productionState: "cancelled",
      updatedAt: new Date().toISOString(),
    };
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      if (order.paymentStatus !== "pending") return false;
      ordersMap.set(order.tokenHash, expired);
      return true;
    }
    const { data: prod, error: prodErr } = await supabase.from("productions")
      .update(productionRow(expired)).eq("order_id", order.id).eq("state", "queued").select("order_id");
    if (prodErr) throw new Error(`Nie udało się wygasić zamówienia: ${prodErr.message}`);
    if (!(prod ?? []).length) return false;
    const { error } = await supabase.from("orders")
      .update({ fulfillment_status: "cancelled", updated_at: expired.updatedAt })
      .eq("id", order.id).eq("payment_status", "pending");
    if (error) throw new Error(`Nie udało się wygasić zamówienia: ${error.message}`);
    return true;
  },

  /**
   * A new e-mail for the order (customer on the order page or admin): written to its own columns
   * (email_corrected and email, migration 0021), which the production's saves never touch, with
   * the change in email_changes; a past bounce is cleared. Returns the order with the new address.
   */
  async changeEmailAsync(order: OrderRecord, to: string, by: string): Promise<OrderRecord> {
    const at = new Date().toISOString();
    const supabase = getSupabaseAdmin();
    let changes = order.emailChanges ?? [];
    if (supabase) {
      const { data } = await supabase.from("orders").select("email_changes").eq("id", order.id).maybeSingle();
      if (Array.isArray(data?.email_changes)) changes = data.email_changes as NonNullable<OrderRecord["emailChanges"]>;
    }
    changes = [...changes, { at, from: order.email, to, by }].slice(-20);
    const updated: OrderRecord = { ...order, email: to, emailOriginal: order.emailOriginal ?? order.email, emailChanges: changes, emailBounce: undefined, updatedAt: at };
    if (supabase) {
      const { error } = await supabase.from("orders").update({
        email: to, email_corrected: to, email_changes: changes, email_bounced_at: null, email_bounce_reason: null, updated_at: at,
      }).eq("id", order.id);
      if (error) throw new Error(/column/i.test(error.message) ? "Brak kolumn e-maila (uruchom migrację 0021_admin_audit.sql)." : `Nie udało się zmienić adresu: ${error.message}`);
    }
    ordersMap.set(order.tokenHash, updated);
    return updated;
  },

  /** The payer's e-mail from the payment (Stripe), written once, apart from the order's own address. */
  async setPayerEmailAsync(orderId: string, email: string): Promise<void> {
    const supabase = getSupabaseAdmin();
    if (!supabase) return;
    const { error } = await supabase.from("orders").update({ payer_email: email.slice(0, 200) }).eq("id", orderId).is("payer_email", null);
    if (error && !/column/i.test(error.message)) console.error("[orderStore] payer e-mail", error.message);
  },

  /** Our e-mail to this address bounced: marks its recent orders (last 30 days). Returns them. */
  async markEmailBouncedAsync(email: string, reason: string): Promise<Array<{ id: string; token_hash: string; recipient_name: string; payment_status: string }>> {
    const supabase = getSupabaseAdmin();
    if (!supabase) return [];
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const address = email.trim().toLowerCase();
    // Matched here, case-insensitively, not in a database filter.
    const { data: recent, error: readError } = await supabase.from("orders")
      .select("id, email, email_corrected").gte("created_at", since).limit(5000);
    if (readError) { console.error("[orderStore] bounce", readError.message); return []; }
    const ids = (recent ?? []).filter((r) => [r.email, r.email_corrected].some((e) => typeof e === "string" && e.trim().toLowerCase() === address)).map((r) => r.id as string);
    if (!ids.length) return [];
    const { data, error } = await supabase.from("orders")
      .update({ email_bounced_at: new Date().toISOString(), email_bounce_reason: reason.slice(0, 300) })
      .in("id", ids)
      .select("id, token_hash, recipient_name, payment_status");
    if (error) { console.error("[orderStore] bounce", error.message); return []; }
    return (data ?? []) as Array<{ id: string; token_hash: string; recipient_name: string; payment_status: string }>;
  },

  findByTokenHash(tokenHash: string): OrderRecord | null {
    return ordersMap.get(tokenHash) ?? null;
  },

  async findByTokenHashAsync(tokenHash: string): Promise<OrderRecord | null> {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { data: row, error: findErr } = await supabase
          .from("orders")
          .select("*")
          .eq("token_hash", tokenHash)
          .maybeSingle();
        if (findErr) {
          console.error("[orderStore] Supabase orders select error:", findErr.message);
        }

        if (row) {
          const { data: prod } = await supabase
            .from("productions")
            .select("order_id, state, title, lyrics, youtube_video_id, youtube_url, last_error, parameters_json")
            .eq("order_id", (row as DbOrderRow).id)
            .maybeSingle();

          const mapped = mapRowToOrder(row as DbOrderRow, prod as DbProductionRow | null);
          ordersMap.set(mapped.tokenHash, mapped);
          return mapped;
        }
      } catch (err) {
        console.warn("[orderStore] Supabase findByTokenHash fallback:", err);
      }
    }
    return ordersMap.get(tokenHash) ?? null;
  },

  listAll(): OrderRecord[] {
    return Array.from(ordersMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  async listAllAsync(): Promise<OrderRecord[]> {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        const { data: rows } = await supabase
          .from("orders")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100);

        if (rows && rows.length > 0) {
          const ids = (rows as DbOrderRow[]).map((r) => r.id);
          const { data: prods } = await supabase
            .from("productions")
            .select("order_id, state, title, lyrics, youtube_video_id, youtube_url, last_error, parameters_json")
            .in("order_id", ids);

          const prodMap = new Map<string, DbProductionRow>();
          for (const p of (prods as DbProductionRow[] | null) || []) {
            prodMap.set(p.order_id, p);
          }

          const mapped = (rows as DbOrderRow[]).map((r) =>
            mapRowToOrder(r, prodMap.get(r.id) ?? null)
          );
          for (const o of mapped) {
            ordersMap.set(o.tokenHash, o);
          }
          return mapped;
        }
      } catch (err) {
        console.warn("[orderStore] Supabase listAll fallback:", err);
      }
    }
    return Array.from(ordersMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },

  /** Paid orders placed since the given time, newest first (e.g. for the Google Ads conversion export). */
  async listPaidSinceAsync(since: string, limit = 1000): Promise<OrderRecord[]> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values())
        .filter((o) => o.paymentStatus === "paid" && o.createdAt >= since)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    const { data: rows, error } = await supabase
      .from("orders")
      .select("*")
      .eq("payment_status", "paid")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    if (!rows?.length) return [];
    const { data: prods } = await supabase
      .from("productions")
      .select("order_id, state, title, lyrics, youtube_video_id, youtube_url, last_error, parameters_json")
      .in("order_id", (rows as DbOrderRow[]).map((r) => r.id));
    const prodMap = new Map((prods as DbProductionRow[] | null ?? []).map((p) => [p.order_id, p]));
    return (rows as DbOrderRow[]).map((r) => mapRowToOrder(r, prodMap.get(r.id) ?? null));
  },

  /**
   * Orders waiting for payment placed since the given time, newest first, in two queries
   * (orders, then their productions). The runner reads these every few seconds, so they are
   * not loaded one by one: that was three queries per order and choked the small database.
   */
  async listAwaitingPaymentSinceAsync(since: string, limit = 60): Promise<OrderRecord[]> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values())
        .filter((o) => o.paymentStatus === "pending" && o.fulfillmentStatus === "awaiting_payment" && o.createdAt >= since)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    }
    const { data: rows, error } = await supabase
      .from("orders")
      .select("*")
      .eq("payment_status", "pending")
      .eq("fulfillment_status", "awaiting_payment")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    if (!rows?.length) return [];
    const { data: prods, error: prodError } = await supabase
      .from("productions")
      .select("order_id, state, title, lyrics, youtube_video_id, youtube_url, last_error, parameters_json")
      .in("order_id", (rows as DbOrderRow[]).map((r) => r.id));
    if (prodError) throw new Error(prodError.message);
    const prodMap = new Map((prods as DbProductionRow[] | null ?? []).map((p) => [p.order_id, p]));
    return (rows as DbOrderRow[]).map((r) => {
      const mapped = mapRowToOrder(r, prodMap.get(r.id) ?? null);
      ordersMap.set(mapped.tokenHash, mapped);
      return mapped;
    });
  },

  async findByIdAsync(orderId: string): Promise<OrderRecord | null> {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      try {
        // The whole row at once (it used to read token_hash first, then the row again).
        const { data: row, error } = await supabase
          .from("orders")
          .select("*")
          .eq("id", orderId)
          .maybeSingle();
        if (error) console.error("[orderStore] findById error:", error.message);
        if (row) {
          const { data: prod } = await supabase
            .from("productions")
            .select("order_id, state, title, lyrics, youtube_video_id, youtube_url, last_error, parameters_json")
            .eq("order_id", orderId)
            .maybeSingle();
          const mapped = mapRowToOrder(row as DbOrderRow, prod as DbProductionRow | null);
          ordersMap.set(mapped.tokenHash, mapped);
          return mapped;
        }
      } catch (err) {
        console.warn("[orderStore] Supabase findById fallback:", err);
      }
    }
    for (const o of ordersMap.values()) if (o.id === orderId) return o;
    return null;
  },

  /** Finds the order whose music job has the given provider task id (Kie callback). */
  async findOrderIdByMusicTaskId(taskId: string): Promise<string | null> {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data, error } = await supabase
        .from("productions")
        .select("order_id")
        .eq("parameters_json->musicJob->>providerJobId", taskId)
        .maybeSingle();
      if (error) console.error("[orderStore] findByMusicTaskId error:", error.message);
      if (data) return (data as { order_id: string }).order_id;
    }
    for (const o of ordersMap.values()) if (o.musicJob?.providerJobId === taskId) return o.id;
    return null;
  },

  /**
   * Atomically moves a production from one state to another. Returns false when
   * another worker already moved it (prevents running the same step twice).
   */
  async claimProductionState(
    order: OrderRecord,
    from: NonNullable<OrderRecord["productionState"]>,
    to: NonNullable<OrderRecord["productionState"]>
  ): Promise<boolean> {
    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();
    if (supabase) {
      const { data, error } = await supabase
        .from("productions")
        .update({ state: to, updated_at: now })
        .eq("order_id", order.id)
        .eq("state", from)
        .select("order_id");
      if (error) {
        console.error("[orderStore] claim error:", error.message);
        return false;
      }
      if (!data || data.length === 0) return false;
    } else if (order.productionState !== from) {
      return false;
    }
    order.productionState = to;
    order.updatedAt = now;
    ordersMap.set(order.tokenHash, order);
    return true;
  },

  /**
   * Heartbeat of a running step: refreshes updated_at while the order is still in that
   * state, so a slow provider is not mistaken for a crashed step.
   */
  async touchProductionState(order: OrderRecord, state: NonNullable<OrderRecord["productionState"]>): Promise<void> {
    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();
    if (supabase) {
      const { error } = await supabase.from("productions").update({ updated_at: now }).eq("order_id", order.id).eq("state", state);
      if (error) console.error("[orderStore] heartbeat error:", error.message);
    } else if (order.productionState === state) {
      order.updatedAt = now;
    }
  },

  /** Order ids of productions that are not finished yet (for the watchdog). */
  /**
   * The production queue for the runner: paid orders that are not finished, oldest first.
   * Unpaid checkouts sit in "queued" and are left out.
   */
  async listQueuedProductions(limit = 100): Promise<Array<{ orderId: string; state: string; updatedAt: string }>> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values())
        .filter((o) => o.paymentStatus === "paid" && o.productionState
          && !["queued", "completed", "failed", "cancelled", "consent_required"].includes(o.productionState))
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
        .slice(0, limit)
        .map((o) => ({ orderId: o.id, state: o.productionState as string, updatedAt: o.updatedAt }));
    }
    const { data, error } = await supabase
      .from("productions")
      .select("order_id,state,updated_at")
      .not("state", "in", "(queued,completed,failed,cancelled,consent_required)")
      .order("updated_at", { ascending: true })
      .limit(limit);
    if (error) throw new Error(`Nie udało się pobrać kolejki produkcji: ${error.message}`);
    return (data as Array<{ order_id: string; state: string; updated_at: string }>).map((r) => ({
      orderId: r.order_id,
      state: r.state,
      updatedAt: r.updated_at,
    }));
  },

  /** How many admin films were created before this moment (turns the Short end cards in order). */
  async countAdminFilmsBefore(createdAt: string): Promise<number> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values()).filter((o) => o.createdByAdmin && o.createdAt < createdAt).length;
    }
    const { count, error } = await supabase
      .from("productions")
      .select("order_id", { count: "exact", head: true })
      .eq("parameters_json->>createdByAdmin", "true")
      .lt("created_at", createdAt);
    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  async listActiveProductionIds(): Promise<Array<{ orderId: string; state: string; updatedAt: string }>> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values())
        .filter((o) => o.paymentStatus === "paid" && o.productionState && !["completed", "failed", "cancelled"].includes(o.productionState))
        .map((o) => ({ orderId: o.id, state: o.productionState as string, updatedAt: o.updatedAt }));
    }
    const { data, error } = await supabase
      .from("productions")
      .select("order_id,state,updated_at")
      .not("state", "in", "(completed,failed,cancelled)")
      .limit(50);
    if (error) {
      console.error("[orderStore] listActive error:", error.message);
      return [];
    }
    return (data as Array<{ order_id: string; state: string; updated_at: string }>).map((r) => ({
      orderId: r.order_id,
      state: r.state,
      updatedAt: r.updated_at,
    }));
  },

  /** Finished orders whose YouTube upload failed, oldest first. */
  async listYouTubeRetryIds(): Promise<string[]> {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return Array.from(ordersMap.values())
        .filter((o) => o.productionState === "completed" && o.youtubeResult?.status === "failed")
        .map((o) => o.id);
    }
    const { data, error } = await supabase
      .from("productions")
      .select("order_id")
      .eq("state", "completed")
      .eq("parameters_json->youtubeResult->>status", "failed")
      .order("updated_at", { ascending: true })
      .limit(20);
    if (error) {
      console.error("[orderStore] listYouTubeRetry error:", error.message);
      return [];
    }
    return (data as Array<{ order_id: string }>).map((r) => r.order_id);
  },

  hasProcessedWebhook(eventId: string): boolean {
    return webhookIds.has(eventId);
  },

  markWebhookProcessed(eventId: string): void {
    webhookIds.add(eventId);
  },
};
