import { describe, expect, it } from "vitest";
import { createOrderSchema } from "@/lib/validation/order";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { motifScene } from "@/workflows/production/pipeline";
import { SURPRISE_GIFTS, pickSurpriseGift } from "@/lib/surprise-gifts";

const base = {
  occasionType: "urodziny", recipientName: "Anna", recipientType: "mama", email: "a@example.pl",
  acceptTerms: true, acceptImmediateDelivery: true, facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
};

describe("film motif", () => {
  it("turns cake, balloons and the customer's idea into card direction", () => {
    expect(motifScene({ motif: { kind: "tort" } })).toContain("cake");
    expect(motifScene({ motif: { kind: "balony" } })).toContain("balloons");
    expect(motifScene({ motif: { kind: "wlasny", text: "czerwony kabriolet" } })).toContain("czerwony kabriolet");
    // People are performers, set at checkout, not card direction.
    expect(motifScene({ motif: { kind: "mezczyzna" } })).toBeUndefined();
    expect(motifScene({ motif: { kind: "zespol" } })).toBeUndefined();
    expect(motifScene({})).toBeUndefined();
    // An e-mail typed (or filled in by the phone) is not a motif: plain card instead.
    expect(motifScene({ motif: { kind: "wlasny", text: "Kmaras@interia.eu" } })).toBeUndefined();
    expect(motifScene({ motif: { kind: "wlasny", text: "tel 600 123 456" } })).toBeUndefined();
  });

  it("draws one of 15 surprise gifts, the same one for the same order, and paints it", () => {
    expect(SURPRISE_GIFTS).toHaveLength(15);
    expect(pickSurpriseGift("order-1")).toEqual(pickSurpriseGift("order-1"));
    const drawn = new Set(Array.from({ length: 200 }, (_, i) => pickSurpriseGift(`o-${i}`).label));
    expect(drawn.size).toBeGreaterThan(10);
    const gift = pickSurpriseGift("order-1");
    expect(motifScene({ motif: { kind: "niespodzianka", text: gift.label } })).toContain(gift.scene);
    expect(createOrderSchema.safeParse({ ...base, motif: "niespodzianka" }).success).toBe(true);
    // What the person loves (customer's description) becomes the surprise, the drawn gift is the fallback.
    const fromLikes = motifScene({ motif: { kind: "niespodzianka", text: gift.label }, hobbies: "Kocha motocykle" });
    expect(fromLikes).toContain("Kocha motocykle");
    expect(fromLikes).toContain(gift.scene);
  });

  it("needs a description for the customer's own idea", () => {
    expect(createOrderSchema.safeParse({ ...base, motif: "wlasny" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, motif: "wlasny", motifText: "kabriolet nad morzem" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, motif: "tort" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, motif: "smok" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, motif: "wlasny", motifText: "jan@wp.pl" }).success).toBe(false);
  });
});

describe("card look by mood", async () => {
  const { cardStyleFor } = await import("@/workflows/production/pipeline");
  const { seedAiConfig } = await import("./helpers/ai-config");
  const { CLASSIC_CARD } = await import("@/lib/ai-config/card-classic");
  const { validateAiConfig } = await import("@/lib/ai-config/schema");
  const cfg = validateAiConfig(seedAiConfig());
  if (!cfg.ok) throw new Error("seed config invalid");

  it("solemn and moving songs get the classic greeting card", () => {
    for (const mood of ["uroczysta", "wzruszajaca"]) {
      const c = cardStyleFor(cfg.config, mood).card;
      expect(c.style).toBe(CLASSIC_CARD.style);
      expect(c.horizontal.layout).toBe(CLASSIC_CARD.horizontal.layout);
      expect(c.horizontal.intro).toBe(cfg.config.card.horizontal.intro);
      expect(c.noPeople).toBe(cfg.config.card.noPeople);
    }
  });

  it("cheerful and funny songs keep the current card config (a funny plain card has its own prompt)", () => {
    expect(cardStyleFor(cfg.config, "wesola")).toBe(cfg.config);
    expect(cardStyleFor(cfg.config, "zabawna")).toBe(cfg.config);
    expect(cardStyleFor(cfg.config, undefined)).toBe(cfg.config);
  });
});
