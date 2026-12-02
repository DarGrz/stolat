import { describe, expect, it } from "vitest";
import { createOrderSchema } from "@/lib/validation/order";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";
import { motifScene } from "@/workflows/production/pipeline";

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
    expect(motifScene({})).toBeUndefined();
  });

  it("needs a description for the customer's own idea", () => {
    expect(createOrderSchema.safeParse({ ...base, motif: "wlasny" }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, motif: "wlasny", motifText: "kabriolet nad morzem" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, motif: "tort" }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, motif: "smok" }).success).toBe(false);
  });
});
