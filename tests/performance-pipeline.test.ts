import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const mocks = vi.hoisted(() => ({ find: vi.fn(), claim: vi.fn(), save: vi.fn(), submit: vi.fn(), snapshots: [] as OrderRecord[] }));
vi.mock("@/lib/orders-store", () => ({
  orderStore: { findByIdAsync: mocks.find, claimProductionState: mocks.claim, saveAsync: mocks.save },
}));
vi.mock("@/services/music/music-service", () => ({
  getMusicProvider: () => ({ name: "kie", submit: mocks.submit }),
}));

import { advanceProduction } from "@/workflows/production/pipeline";
import { RECIPIENT_PROFILES, selectPerformance } from "@/workflows/production/profiles";

const order: OrderRecord = {
  id: "order-1", tokenHash: "hash", occasionType: "custom", recipientName: "Anna",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "queued",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  productionState: "paid",
  lyricsResult: { provider: "mock", title: "Test", lyrics: "Test", musicPrompt: "", animationPrompt: "", mood: "wesola" },
  createdAt: "2026-01-01", updatedAt: "2026-01-01",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.snapshots.length = 0;
  mocks.claim.mockImplementation(async (claimed: OrderRecord, _from: string, to: OrderRecord["productionState"]) => {
    claimed.productionState = to;
    return true;
  });
  mocks.save.mockImplementation(async (saved: OrderRecord) => {
    mocks.snapshots.push(structuredClone(saved));
  });
  mocks.submit.mockResolvedValue({ provider: "kie", providerJobId: "job", status: "queued", licenseVersion: "v1" });
});

afterEach(() => vi.unstubAllEnvs());

describe("production performer lineup", () => {
  it("makes customer films without singers by default", async () => {
    mocks.find.mockResolvedValue(structuredClone(order));
    expect(await advanceProduction(order.id)).toBe(true);
    expect(mocks.snapshots.at(-1)?.performance).toBeUndefined();
  });

  it("persists the selected lineup before submitting matching music", async () => {
    vi.stubEnv("CUSTOMER_PERFORMERS", "true");
    mocks.find.mockResolvedValue(structuredClone(order));
    const expected = selectPerformance(order.id, RECIPIENT_PROFILES.przyjaciolka.vocal);
    mocks.submit.mockImplementation(async (input: { musicPrompt: string }) => {
      expect(mocks.snapshots.some((saved) => saved.performance?.kind === expected.kind)).toBe(true);
      if (expected.kind === "duet") expect(input.musicPrompt).toContain("one male and one female singer");
      else expect(input.musicPrompt).toContain("male lead vocal only");
      return { provider: "kie", providerJobId: "job", status: "queued", licenseVersion: "v1" };
    });
    expect(await advanceProduction(order.id)).toBe(true);
    const saved = mocks.snapshots.at(-1);
    expect(saved).toBeDefined();
    expect(saved?.performance).toEqual(expected);
    expect(saved?.productionState).toBe("lyrics_ready");
  });

  it("retains a solo voice and discards old clips when regenerating legacy music", async () => {
    vi.stubEnv("CUSTOMER_PERFORMERS", "true");
    mocks.find.mockResolvedValue({
      ...structuredClone(order),
      musicJob: { provider: "kie", providerJobId: "old", status: "completed", licenseVersion: "v1" },
      assets: { baseImage: "image", scenes: ["old"], verticalClip: "old-vertical", short9x16: "old-short" },
    });
    expect(await advanceProduction(order.id)).toBe(true);
    const saved = mocks.snapshots.at(-1);
    expect(saved).toBeDefined();
    expect(saved?.performance).toEqual({ kind: "solo", lead: "male" });
    expect(saved?.assets?.baseImage).toBe("image");
    expect(saved?.assets?.scenes).toBeUndefined();
    expect(saved?.assets?.verticalClip).toBeUndefined();
    expect(saved?.assets?.short9x16).toBeUndefined();
  });

  it("leaves admin films made without singers as they are", async () => {
    mocks.find.mockResolvedValue({ ...structuredClone(order), createdByAdmin: true });
    expect(await advanceProduction(order.id)).toBe(true);
    expect(mocks.snapshots.at(-1)?.performance).toBeUndefined();
    expect(mocks.submit.mock.calls[0][0].musicPrompt).toContain("male lead vocal only");
  });
});
