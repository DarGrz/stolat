import { describe, expect, it, vi } from "vitest";
import { createOrderSchema } from "@/lib/validation/order";
import { generateOrderToken, hashToken } from "@/lib/security/tokens";
import { encryptSecret, decryptSecret } from "@/lib/security/crypto";
import { generateSongLyrics } from "@/services/lyrics/lyrics-service";
import { getMusicProvider } from "@/services/music/music-service";
import { buildGraphicPrompt, buildMusicStyle, RECIPIENT_PROFILES } from "@/workflows/production/profiles";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

describe("orders without an occasion", () => {
  it("uses general wishes without birthday assumptions in text and visual prompts", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    try {
      const song = await generateSongLyrics(cfg, { occasionType: "custom", recipientName: "Anna", mood: "wesola" });
      expect(song.lyrics).not.toMatch(/urodzin|imienin|sto lat/i);
      expect(song.musicPrompt).not.toMatch(/birthday/i);
      expect(buildMusicStyle(cfg, RECIPIENT_PROFILES.przyjaciolka, true).style).not.toMatch(/birthday|romantic/i);
      const prompt = buildGraphicPrompt(cfg, { dedication: { recipient: "Anna" }, seed: "test" });
      expect(prompt).toContain("without a specific occasion");
      expect(prompt).toContain("do not mention or invent any occasion");
      expect(prompt).toContain("Wszystkiego, co daje radość!");
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("createOrderSchema", () => {
  it("accepts a manually entered name without a relationship and up to 400 description characters", () => {
    const input = {
      recipientName: "łucja", hobbies: "x".repeat(400), email: "klient@example.com",
      acceptTerms: true, acceptImmediateDelivery: true, facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
    };
    expect(createOrderSchema.parse(input).recipientName).toBe("Łucja");
    expect(createOrderSchema.safeParse({ ...input, hobbies: "x".repeat(401) }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, email: "" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, acceptTerms: false }).success).toBe(false);
    // Publishing is optional: a private order has no consent version.
    expect(createOrderSchema.safeParse({ ...input, facebookConsentVersion: undefined }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...input, facebookConsentVersion: "older" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, allowPublicDistribution: true }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...input, allowPublicDistribution: true, facebookConsentVersion: undefined }).success).toBe(false);
    // The live concert plays the film on our YouTube channel: only with the consent.
    expect(createOrderSchema.safeParse({ ...input, concert: true }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...input, concert: true, allowPublicDistribution: true }).success).toBe(true);
  });
  it("accepts valid birthday order", () => {
    const result = createOrderSchema.safeParse({
      occasionType: "urodziny",
      recipientName: "Andrzej",
      age: 50,
      hobbies: "góry, wędkarstwo",
      email: "klient@example.com",
      acceptTerms: true,
      acceptImmediateDelivery: true,
      facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
      recipientType: "mama",
      allowPublicDistribution: false,
    });
    expect(result.success).toBe(true);
  });

  it("accepts a missing occasion and rejects a one-character custom occasion", () => {
    const result = createOrderSchema.safeParse({
      occasionType: "custom",
      recipientName: "Anna",
      email: "klient@example.com",
      acceptTerms: true,
      acceptImmediateDelivery: true,
      facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
      recipientType: "mama",
    });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.customOccasion).toBeUndefined();
    expect(createOrderSchema.safeParse({
      occasionType: "custom", customOccasion: "x", recipientName: "Anna",
      email: "klient@example.com", acceptTerms: true, acceptImmediateDelivery: true, facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
    }).success).toBe(false);
    const empty = createOrderSchema.parse({
      recipientName: "Anna", email: "klient@example.com", acceptTerms: true, acceptImmediateDelivery: true, facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
      customOccasion: "   ",
    });
    expect(empty.occasionType).toBe("custom");
    expect(empty.customOccasion).toBeUndefined();
  });

  it("requires valid 10-digit NIP for B2B invoice", () => {
    const result = createOrderSchema.safeParse({
      occasionType: "urodziny",
      recipientName: "Marek",
      email: "klient@example.com",
      wantsInvoice: true,
      invoiceType: "b2b",
      companyName: "Firma Sp. z o.o.",
      nip: "123",
      acceptTerms: true,
      acceptImmediateDelivery: true,
      facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
      recipientType: "mama",
    });
    expect(result.success).toBe(false);
  });
});

describe("tokens & lyrics", () => {
  it("hashes generated tokens deterministically", () => {
    const token = generateOrderToken();
    expect(token.length).toBeGreaterThanOrEqual(32);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(token);
  });

  it("generates Polish lyrics containing recipient name", async () => {
    const lyrics = await generateSongLyrics(cfg, {
      occasionType: "urodziny",
      recipientName: "Andrzej",
      age: 50,
      hobbies: "góry",
      musicStyle: "auto",
      mood: "wesola",
    });
    expect(lyrics.title).toContain("Andrzej");
    expect(lyrics.lyrics).toContain("Andrzej");
    expect(lyrics.provider).toBe("mock");
  });

  it("encrypts and decrypts OAuth secrets symmetrically", () => {
    const encrypted = encryptSecret("yt-refresh-token-demo");
    expect(encrypted).not.toContain("yt-refresh-token-demo");
    expect(decryptSecret(encrypted)).toBe("yt-refresh-token-demo");
  });

  it("uses MockMusicProvider when no music credentials are configured", async () => {
    const provider = getMusicProvider();
    expect(provider.name).toBe("mock");
    const job = await provider.submit({
      orderId: "ord-1",
      title: "Sto Lat, Andrzej!",
      lyrics: "Test lyrics",
      musicPrompt: "Warm pop",
    });
    expect(job.status).toBe("completed");
  });
});
