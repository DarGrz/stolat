import { describe, expect, it } from "vitest";
import { APP_CONFIG, orderPriceGrosze } from "@/lib/config";
import { paymentLines } from "@/lib/payment-session";

describe("orderPriceGrosze", () => {
  it("adds nothing for the man, 10 zł for the woman and 15 zł for a duet or a band", () => {
    const base = APP_CONFIG.priceGrosze;
    expect(orderPriceGrosze("mezczyzna")).toBe(base);
    expect(orderPriceGrosze("kobieta")).toBe(base + 1000);
    expect(orderPriceGrosze("duet")).toBe(base + 1500);
    expect(orderPriceGrosze("zespol")).toBe(base + 1500);
    for (const m of [undefined, "tort", "balony", "niespodzianka", "wlasny"]) expect(orderPriceGrosze(m)).toBe(base);
  });
});

describe("paymentLines", () => {
  it("shows the singers as a separate extra", () => {
    const lines = paymentLines({ amountGrosze: orderPriceGrosze("duet"), motif: { kind: "duet" } });
    expect(lines).toHaveLength(2);
    expect(lines[0].amountGrosze).toBe(APP_CONFIG.priceGrosze);
    expect(lines[1]).toMatchObject({ extra: true, amountGrosze: 1500 });
    expect(lines[1].name).toContain("Wokaliści");
  });

  it("keeps one line without singers", () => {
    expect(paymentLines({ amountGrosze: APP_CONFIG.priceGrosze, motif: { kind: "tort" } })).toEqual([{ name: APP_CONFIG.productName, amountGrosze: APP_CONFIG.priceGrosze }]);
  });
});
