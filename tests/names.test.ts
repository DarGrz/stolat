import { describe, expect, it } from "vitest";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { createOrderSchema } from "@/lib/validation/order";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

describe("capitalizeName", () => {
  it.each([
    ["andrzej", "Andrzej"],
    ["łukasz", "Łukasz"],
    ["żaneta", "Żaneta"],
    ["anna maria", "Anna Maria"],
    ["ania i tomek", "Ania i Tomek"],
    ["kasia z bartkiem", "Kasia z Bartkiem"],
    ["anna-maria", "Anna-Maria"],
    ["mama", "Mama"],
    ["DJ", "DJ"],
    ["McDonald", "McDonald"],
    ["i tomek", "I Tomek"],
    ["ania ", "Ania "],
    ["", ""],
  ])("%s → %s", (input, expected) => {
    expect(capitalizeName(input)).toBe(expected);
  });
});

describe("capitalizeFirst", () => {
  it.each([
    ["od całej ekipy", "Od całej ekipy"],
    ["łukasz", "Łukasz"],
    ["Ania i Tomek", "Ania i Tomek"],
    ["", ""],
  ])("%s → %s", (input, expected) => {
    expect(capitalizeFirst(input)).toBe(expected);
  });
});

describe("createOrderSchema name normalization", () => {
  it("capitalizes recipient and sender names", () => {
    const result = createOrderSchema.parse({
      occasionType: "urodziny",
      recipientName: "  wiktor ",
      senderName: "od całej ekipy",
      email: "test@example.com",
      acceptTerms: true,
      acceptImmediateDelivery: true,
      facebookConsentVersion: FACEBOOK_CONSENT_VERSION,
      recipientType: "mama",
    });
    expect(result.recipientName).toBe("Wiktor");
    expect(result.senderName).toBe("Od całej ekipy");
  });
});

describe("lookupName across genders", () => {
  it("declines a name typed as itself even when the recipient is of the other gender", async () => {
    const { lookupName } = await import("@/lib/names");
    expect(lookupName("Janusz", "female")?.genitive).toBe("Janusza");
    expect(lookupName("Anna", "male")?.genitive).toBe("Anny");
  });
});
