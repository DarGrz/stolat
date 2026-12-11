import { describe, expect, it } from "vitest";
import { wantsPreviewCard } from "@/workflows/production/song-preview";
import { OWN_CARD_BEFORE_PAYMENT } from "@/lib/config";

describe("card before payment", () => {
  it("is off (the order page shows the demo clip), and never for a photo, a drawn card or a free song", () => {
    expect(wantsPreviewCard({})).toBe(OWN_CARD_BEFORE_PAYMENT);
    expect(wantsPreviewCard({ assets: { previewCard: "video/x/preview-card.png" } })).toBe(false);
    expect(wantsPreviewCard({ songPreview: { cardAttempts: 2 } })).toBe(false);
    expect(wantsPreviewCard({ photo: { companion: "none" } as never })).toBe(false);
    expect(wantsPreviewCard({ freeSong: {} as never })).toBe(false);
  });
});

import { senderGenitive } from "@/lib/names";
describe("sender on the card", () => {
  it("takes the genitive from the names table, also when typed already inflected", () => {
    expect(senderGenitive("Jarek")).toBe("Jarka");
    expect(senderGenitive("Jarka")).toBe("Jarka");
    expect(senderGenitive("jarka ")).toBe("Jarka");
    expect(senderGenitive("Ewelina")).toBe("Eweliny");
    expect(senderGenitive("Kasia i Tomek")).toBeNull();
    expect(senderGenitive("Xyzzy")).toBeNull();
  });
});
