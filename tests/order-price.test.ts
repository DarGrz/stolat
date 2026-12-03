import { describe, expect, it } from "vitest";
import { APP_CONFIG, orderPriceGrosze } from "@/lib/config";

describe("orderPriceGrosze", () => {
  it("charges the singers price only for a film with singers", () => {
    for (const m of ["mezczyzna", "kobieta", "duet", "zespol"]) expect(orderPriceGrosze(m)).toBe(APP_CONFIG.singersPriceGrosze);
    for (const m of [undefined, "tort", "balony", "niespodzianka", "wlasny"]) expect(orderPriceGrosze(m)).toBe(APP_CONFIG.priceGrosze);
  });
});

describe("paymentLines", () => {
  it("shows the singers as a separate extra", async () => {
    const { paymentLines } = await import("@/lib/payment-session");
    const lines = paymentLines({ amountGrosze: APP_CONFIG.singersPriceGrosze, motif: { kind: "duet" } });
    expect(lines).toHaveLength(2);
    expect(lines[0].amountGrosze).toBe(APP_CONFIG.priceGrosze);
    expect(lines[1]).toMatchObject({ extra: true, amountGrosze: APP_CONFIG.singersPriceGrosze - APP_CONFIG.priceGrosze });
    expect(lines[1].name).toContain("Wokaliści");
    expect(lines.reduce((s, l) => s + l.amountGrosze, 0)).toBe(APP_CONFIG.singersPriceGrosze);
  });

  it("keeps one line without singers", async () => {
    const { paymentLines } = await import("@/lib/payment-session");
    expect(paymentLines({ amountGrosze: APP_CONFIG.priceGrosze, motif: { kind: "tort" } })).toEqual([{ name: APP_CONFIG.productName, amountGrosze: APP_CONFIG.priceGrosze }]);
  });
});
