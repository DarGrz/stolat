import { describe, expect, it } from "vitest";
import { APP_CONFIG, CONCERT_EXTRA_GROSZE, PHOTO_EXTRA_GROSZE, orderPriceGrosze } from "@/lib/config";
import { paymentLines } from "@/lib/payment-session";
import { checkPhotoVerdict, faceCrop } from "@/lib/photo-card";
import { createOrderSchema } from "@/lib/validation/order";
import { photoCardPeople, playfulCardPrompt } from "@/workflows/production/card-moods";
import { romanticOrder } from "@/workflows/production/pipeline";
import { NO_PHOTO, photoComplete, photoPayload, type PhotoPick } from "@/components/generator/PhotoStep";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();
const ID = "6f9619ff-8b86-4d11-b42d-00c04fc964ff";

describe("photo card price", () => {
  it("adds 19,99 zł, shown as its own payment line", () => {
    expect(PHOTO_EXTRA_GROSZE).toBe(1999);
    expect(orderPriceGrosze("tort", false, true)).toBe(APP_CONFIG.priceGrosze + PHOTO_EXTRA_GROSZE);
    const lines = paymentLines({ amountGrosze: orderPriceGrosze("tort", false, true), motif: { kind: "tort" }, photo: { companion: "none", consentAt: "x" } });
    expect(lines.map((l) => l.amountGrosze)).toEqual([APP_CONFIG.priceGrosze, PHOTO_EXTRA_GROSZE]);
    expect(lines[1]!.name).toContain("Karta ze zdjęciem");
  });

  it("adds up with the concert", () => {
    expect(orderPriceGrosze("tort", true, true)).toBe(APP_CONFIG.priceGrosze + PHOTO_EXTRA_GROSZE + CONCERT_EXTRA_GROSZE);
  });
});

describe("photo check verdict", () => {
  const face = { box_2d: [100, 100, 400, 300] as [number, number, number, number] };
  it("accepts a private photo of adults", () => {
    expect(checkPhotoVerdict({ faces: [face] })).toBeNull();
  });
  it("rejects children anywhere in the photo, nudity, public figures and photos from the internet", () => {
    expect(checkPhotoVerdict({ faces: [face], minor: true })).toMatch(/dziecko/);
    expect(checkPhotoVerdict({ faces: [face, { ...face, minor: true }] })).toMatch(/dziecko/);
    expect(checkPhotoVerdict({ faces: [face], nudity: true })).toMatch(/nie możemy/);
    expect(checkPhotoVerdict({ faces: [face], famous: true })).toMatch(/internetu lub osoby publicznej/);
    expect(checkPhotoVerdict({ faces: [face], fromInternet: true })).toMatch(/internetu/);
    expect(checkPhotoVerdict({ faces: [] })).toMatch(/twarzy/);
  });
});

describe("faceCrop", () => {
  it("keeps head and shoulders around the face, inside the photo", () => {
    const c = faceCrop([0.4, 0.3, 0.1, 0.15], 1000, 800);
    expect(c.left).toBeGreaterThanOrEqual(0);
    expect(c.top).toBeGreaterThanOrEqual(0);
    expect(c.left + c.width).toBeLessThanOrEqual(1000);
    expect(c.top + c.height).toBeLessThanOrEqual(800);
    // The face is inside the crop.
    expect(c.left).toBeLessThanOrEqual(400);
    expect(c.left + c.width).toBeGreaterThanOrEqual(500);
    expect(c.top).toBeLessThanOrEqual(240);
    expect(c.top + c.height).toBeGreaterThanOrEqual(360);
  });
  it("stays inside the photo for a face at the edge", () => {
    const c = faceCrop([0.9, 0.85, 0.1, 0.15], 1200, 900);
    expect(c.left + c.width).toBeLessThanOrEqual(1200);
    expect(c.top + c.height).toBeLessThanOrEqual(900);
    expect(c.width).toBeGreaterThan(0);
  });
});

describe("photo card prompt", () => {
  const base = { recipientName: "Marek", recipientGender: "male" as const, age: 35, romantic: false, partyHat: true };
  it("keeps the recipient's face from the first photo, smiling naturally", () => {
    const who = photoCardPeople({ ...base, companion: "none", motif: "tort" });
    expect(who).toContain("first reference photo");
    expect(who).toContain("recognisable");
    expect(who).toMatch(/party hat/);
    expect(who).toMatch(/open eyes/);
    expect(who).not.toContain("second reference photo");
  });
  it("puts the customer from the second photo next to them, handing the gift", () => {
    const who = photoCardPeople({ ...base, companion: "self", motif: "balony" });
    expect(who).toContain("second reference photo");
    expect(who).toMatch(/hands them a lavish bunch of shiny balloons/);
  });
  it("draws an invented partner for a couple's occasion", () => {
    const who = photoCardPeople({ ...base, companion: "woman", romantic: true, partyHat: false });
    expect(who).toMatch(/invented strikingly beautiful woman/);
    expect(who).toMatch(/not a real or famous person/);
    expect(who).toMatch(/partner/);
    expect(who).not.toMatch(/party hat/);
  });
  it("replaces the laughing adult in the playful card", () => {
    const who = photoCardPeople({ ...base, companion: "man" });
    const prompt = playfulCardPrompt(cfg, { dedication: { recipient: "Marek", occasion: "urodziny" }, orientation: "horizontal", who });
    expect(prompt).toContain("invented strikingly handsome man");
    expect(prompt).not.toMatch(/laughing with eyes closed/);
  });
  it("knows a couple's occasion", () => {
    expect(romanticOrder({ occasionType: "custom", customOccasion: "Rocznica ślubu" })).toBe(true);
    expect(romanticOrder({ occasionType: "urodziny", recipientType: "zona" })).toBe(true);
    expect(romanticOrder({ occasionType: "urodziny", recipientType: "przyjaciel" })).toBe(false);
  });
});

describe("photo in the form and the order", () => {
  const pick = (face: number, small = false): PhotoPick => ({ id: ID, url: "blob:x", width: 1000, height: 800, faces: [{ box: [0.1, 0.1, 0.2, 0.2], small }], face });
  it("needs a face, the customer's photo when they are on the card, and the consent", () => {
    expect(photoComplete(NO_PHOTO)).toBe(false);
    expect(photoComplete({ recipient: pick(0), companion: "none", consent: false })).toBe(false);
    expect(photoComplete({ recipient: pick(0), companion: "none", consent: true })).toBe(true);
    expect(photoComplete({ recipient: pick(-1), companion: "none", consent: true })).toBe(false);
    expect(photoComplete({ recipient: pick(0, true), companion: "none", consent: true })).toBe(false);
    expect(photoComplete({ recipient: pick(0), companion: "self", consent: true })).toBe(false);
    expect(photoComplete({ recipient: pick(0), companion: "self", self: pick(0), consent: true })).toBe(true);
    expect(photoPayload({ recipient: pick(0), companion: "woman", self: pick(0), consent: true }))
      .toEqual({ recipient: { id: ID, face: 0 }, companion: "woman", self: undefined, consent: true });
  });

  const order = { recipientName: "Marek", email: "a@example.com", acceptTerms: true, acceptImmediateDelivery: true };
  it("is validated: consent required, the customer's photo with 'self', adults only", () => {
    expect(createOrderSchema.safeParse({ ...order, photo: { recipient: { id: ID, face: 0 }, companion: "none", consent: true } }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...order, photo: { recipient: { id: ID, face: 0 }, companion: "none" } }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...order, photo: { recipient: { id: ID, face: 0 }, companion: "self", consent: true } }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...order, age: 12, photo: { recipient: { id: ID, face: 0 }, companion: "none", consent: true } }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...order, photo: { recipient: { id: "x", face: 0 }, companion: "none", consent: true } }).success).toBe(false);
  });
});

describe("admin film with photos", () => {
  const face = { id: "1cc4dd4e-f052-4fae-b374-9e80d5ef3f29", face: 0 };
  const base = { recipientName: "Marek", age: 40, motif: "tort" };
  it("accepts the photo in the panel", async () => {
    const { adminOrderSchema } = await import("@/lib/validation/admin-order");
    expect(adminOrderSchema.safeParse({ ...base, photo: { recipient: face, companion: "woman", consent: true } }).success).toBe(true);
  });
  it("needs the customer's own photo for 'Ty' and an adult", async () => {
    const { adminOrderSchema } = await import("@/lib/validation/admin-order");
    expect(adminOrderSchema.safeParse({ ...base, photo: { recipient: face, companion: "self", consent: true } }).success).toBe(false);
    expect(adminOrderSchema.safeParse({ ...base, age: 12, photo: { recipient: face, companion: "none", consent: true } }).success).toBe(false);
  });
});
