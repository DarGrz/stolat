import { describe, expect, it } from "vitest";
import { APP_CONFIG, orderPriceGrosze } from "@/lib/config";

describe("orderPriceGrosze", () => {
  it("charges the singers price only for a film with singers", () => {
    for (const m of ["mezczyzna", "kobieta", "duet", "zespol"]) expect(orderPriceGrosze(m)).toBe(APP_CONFIG.singersPriceGrosze);
    for (const m of [undefined, "tort", "balony", "niespodzianka", "wlasny"]) expect(orderPriceGrosze(m)).toBe(APP_CONFIG.priceGrosze);
  });
});
