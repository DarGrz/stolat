import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderRecord } from "@/types/order";

const db = vi.hoisted(() => ({
  order: null as Record<string, unknown> | null,
  production: null as Record<string, unknown> | null,
  productionError: false,
}));

vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    from: (table: string) => ({
      upsert: async (value: Record<string, unknown>) => {
        if (table === "orders") db.order = value;
        else if (db.productionError) return { error: { message: "write failed" } };
        else db.production = value;
        return { error: null };
      },
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: table === "orders" ? db.order : db.production, error: null }),
        }),
      }),
    }),
  }),
}));

import { orderStore } from "@/lib/orders-store";

const order: OrderRecord = {
  id: "order-1", tokenHash: "hash", occasionType: "custom", recipientName: "Anna",
  musicStyle: "auto", mood: "wesola", email: "test@example.com", wantsInvoice: false,
  amountGrosze: 2900, currency: "PLN", paymentStatus: "paid", fulfillmentStatus: "queued",
  invoiceStatus: "pending", allowPublicDistribution: true, termsVersion: "test",
  productionState: "paid", performance: { kind: "duet", lead: "male" },
  createdAt: "2026-01-01", updatedAt: "2026-01-01",
};

beforeEach(() => {
  db.order = null;
  db.production = null;
  db.productionError = false;
});

describe("performer lineup persistence", () => {
  it("preserves the lineup across a database save and reload", async () => {
    await orderStore.saveAsync(structuredClone(order));
    const restored = await orderStore.findByTokenHashAsync(order.tokenHash);
    expect(restored?.performance).toEqual(order.performance);
  });

  it("fails explicitly if the selected lineup cannot be saved", async () => {
    db.productionError = true;
    await expect(orderStore.saveAsync(structuredClone(order))).rejects.toThrow("Production persist failed");
  });
});
