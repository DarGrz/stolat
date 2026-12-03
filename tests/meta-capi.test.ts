import { describe, expect, it } from "vitest";
import { metaClickId } from "@/lib/attribution";
import { metaPurchasePayload, reportsToMeta } from "@/services/meta/conversions-api";
import { purchaseEventId } from "@/lib/checkout-confirmation";
import type { OrderRecord } from "@/types/order";

const order = {
  id: "11111111-2222-3333-4444-555555555555", email: " Jan@Wp.pl ", amountGrosze: 2900, currency: "PLN",
  visitor: { source: "facebook", marketing: true, ip: "1.2.3.4", userAgent: "UA", fbc: "fb.1.1700000000000.AbC_123-xyz", fbp: "fb.1.1700000000000.123" },
} as unknown as OrderRecord;

describe("Meta purchase from the server", () => {
  it("makes the click id from the cookie or from fbclid", () => {
    expect(metaClickId("fb.1.1700000000000.AbC_123", undefined)).toBe("fb.1.1700000000000.AbC_123");
    expect(metaClickId(undefined, "?utm_source=fb&fbclid=IwAR0abcdefghij", 42)).toBe("fb.1.42.IwAR0abcdefghij");
    expect(metaClickId(undefined, "?utm_source=fb")).toBeUndefined();
    expect(metaClickId("bad<script>", undefined)).toBeUndefined();
  });

  it("sends the purchase with the Pixel's event id, the hashed e-mail and the click id", () => {
    const event = metaPurchasePayload(order, 1_700_000_000_000).data[0]!;
    expect(event.event_id).toBe(purchaseEventId(order.id));
    expect(event.event_time).toBe(1_700_000_000);
    expect(event.user_data.em[0]).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(event)).not.toContain("jan@wp.pl");
    expect(event.user_data.fbc).toBe("fb.1.1700000000000.AbC_123-xyz");
    expect(event.custom_data).toEqual({ value: 29, currency: "PLN" });
  });

  it("reports only customers' orders with marketing consent", () => {
    expect(reportsToMeta(order)).toBe(true);
    expect(reportsToMeta({ ...order, visitor: { source: "facebook" } } as OrderRecord)).toBe(false);
    expect(reportsToMeta({ ...order, createdByAdmin: true } as OrderRecord)).toBe(false);
  });
});
