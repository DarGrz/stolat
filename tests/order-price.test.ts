import { describe, expect, it } from "vitest";
import { APP_CONFIG, CONCERT_EXTRA_GROSZE, orderPriceGrosze } from "@/lib/config";
import { paymentLines } from "@/lib/payment-session";

describe("orderPriceGrosze", () => {
  it("costs 99 zł by default", () => {
    if (!process.env.NEXT_PUBLIC_PRODUCT_PRICE_GROSZE) expect(APP_CONFIG.priceGrosze).toBe(9900);
  });

  it("includes every singer, musician and motif in the price", () => {
    const base = APP_CONFIG.priceGrosze;
    for (const m of [undefined, "tort", "balony", "niespodzianka", "wlasny", "mezczyzna", "kobieta", "duet", "zespol", "orkiestra_deta", "akordeon", "kot", "mikolaj"]) {
      expect(orderPriceGrosze(m)).toBe(base);
    }
  });

  it("adds 29,99 zł for the concert", () => {
    expect(CONCERT_EXTRA_GROSZE).toBe(2999);
    expect(orderPriceGrosze("tort", true)).toBe(APP_CONFIG.priceGrosze + CONCERT_EXTRA_GROSZE);
    expect(orderPriceGrosze("duet", true)).toBe(APP_CONFIG.priceGrosze + CONCERT_EXTRA_GROSZE);
  });
});

describe("paymentLines", () => {
  it("shows the concert as its own extra", () => {
    const lines = paymentLines({ amountGrosze: orderPriceGrosze("duet", true), motif: { kind: "duet" }, concert: true });
    expect(lines.map((l) => l.amountGrosze)).toEqual([APP_CONFIG.priceGrosze, CONCERT_EXTRA_GROSZE]);
    expect(lines[1].name).toContain("Koncert Życzeń");
  });

  it("keeps one line with singers, as they are included", () => {
    expect(paymentLines({ amountGrosze: APP_CONFIG.priceGrosze, motif: { kind: "duet" } })).toEqual([{ name: APP_CONFIG.productName, amountGrosze: APP_CONFIG.priceGrosze }]);
  });
});
