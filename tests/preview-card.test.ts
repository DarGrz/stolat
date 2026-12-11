import { describe, expect, it } from "vitest";
import { wantsPreviewCard } from "@/workflows/production/song-preview";

describe("card before payment", () => {
  it("is drawn for an order without a photo, once, and never for a free song", () => {
    expect(wantsPreviewCard({})).toBe(true);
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
