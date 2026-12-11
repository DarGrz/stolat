import { describe, expect, it } from "vitest";
import {
  campaignCountry, inMarket, marketOf, normalizeCountry, requestCountry, resolveCustomerCountry, utmTags,
} from "@/lib/market/country";
import {
  computeVat, DEFAULT_MARKET_SETTINGS, normalizeMarketSettings, saleKind, splitGross, thresholdForYear,
} from "@/lib/market/vat";
import { payuEvidence, stripeEvidence } from "@/lib/market/payment-evidence";
import { vatExportCsv, warsawMidnight } from "@/lib/market/export";
import { computeMarketStats, type StatsOrder } from "@/lib/market/stats";
import { marketFromRow } from "@/lib/orders-store";

describe("country of a request and a campaign", () => {
  it("reads Vercel's IP country and never defaults to PL", () => {
    expect(requestCountry(new Request("https://x", { headers: { "x-vercel-ip-country": "de" } }))).toBe("DE");
    expect(requestCountry(new Request("https://x"))).toBeNull();
    expect(normalizeCountry("XX")).toBeNull();
    expect(normalizeCountry("T1")).toBeNull();
  });

  it("takes the market right after the brand in utm_campaign", () => {
    expect(campaignCountry("?utm_campaign=stolatci_de_pl")).toBe("DE");
    expect(campaignCountry("?utm_campaign=STOLATCI.PL")).toBe("PL");
    expect(campaignCountry("?utm_campaign=lato2026_de")).toBeNull();
    expect(campaignCountry(undefined)).toBeNull();
  });

  it("keeps the UTM tags as they were", () => {
    expect(utmTags("?utm_source=facebook&utm_campaign=stolatci_de_pl&utm_content=film1&fbclid=x")).toEqual({ source: "facebook", campaign: "stolatci_de_pl", content: "film1" });
    expect(utmTags("?fbclid=x")).toBeUndefined();
  });

  it("puts countries into markets", () => {
    expect(marketOf("PL")).toBe("PL");
    expect(marketOf("DE")).toBe("DE");
    expect(marketOf("AT")).toBe("EU");
    expect(marketOf("GB")).toBe("NON_EU");
    expect(marketOf(null)).toBe("UNKNOWN");
    expect(inMarket(null, "UNKNOWN")).toBe(true);
    expect(inMarket("DE", "all")).toBe(true);
    expect(inMarket("DE", "PL")).toBe(false);
  });
});

describe("customer's country from the evidence", () => {
  it("is unknown without data", () => {
    expect(resolveCustomerCountry({})).toEqual({ country: null, status: "nieustalony", agreeing: [], conflicting: [] });
  });

  it("a Pole in Germany paying with BLIK stays in Germany, one source", () => {
    const r = resolveCustomerCountry({ ip: "DE", payment: "PL", card: null });
    expect(r.country).toBe("DE");
    expect(r.status).toBe("jedno_zrodlo");
    expect(r.conflicting).toEqual(["payment"]);
  });

  it("IP and billing address agreeing confirm the country, a Polish card does not change it", () => {
    expect(resolveCustomerCountry({ ip: "DE", billing: "DE", card: "PL" })).toMatchObject({ country: "DE", status: "potwierdzony" });
  });

  it("IP and billing address disagreeing need verification", () => {
    expect(resolveCustomerCountry({ ip: "DE", billing: "PL" })).toMatchObject({ country: "PL", status: "do_weryfikacji" });
  });

  it("uses the card only when nothing else is known", () => {
    expect(resolveCustomerCountry({ card: "DE" })).toMatchObject({ country: "DE", status: "jedno_zrodlo" });
  });
});

describe("VAT", () => {
  const settings = (mode: "off" | "pl" | "destination") => ({ ...DEFAULT_MARKET_SETTINGS, vatMode: mode });

  it("splits a gross price", () => {
    expect(splitGross(9900, 23)).toEqual({ net: 8049, vat: 1851 });
    expect(splitGross(9900, 19)).toEqual({ net: 8319, vat: 1581 });
  });

  it("records nothing until a mode is chosen", () => {
    expect(computeVat(settings("off"), { grossGrosze: 9900, customerCountry: "DE", status: "potwierdzony" })).toBeNull();
    expect(normalizeMarketSettings(null).vatMode).toBe("off");
    expect(normalizeMarketSettings({ vatMode: "weird" }).vatMode).toBe("off");
  });

  it("Polish mode taxes every sale in PL", () => {
    expect(computeVat(settings("pl"), { grossGrosze: 9900, customerCountry: "DE", status: "potwierdzony" }))
      .toMatchObject({ vatCountry: "PL", vatRate: 23, netAmount: 8049, vatAmount: 1851, taxScheme: "PL" });
  });

  it("destination mode uses the consumer's EU rate only when the country is established", () => {
    expect(computeVat(settings("destination"), { grossGrosze: 9900, customerCountry: "DE", status: "jedno_zrodlo" }))
      .toMatchObject({ vatCountry: "DE", vatRate: 19, taxScheme: "OSS", grossAmount: 9900 });
    expect(computeVat(settings("destination"), { grossGrosze: 9900, customerCountry: "DE", status: "do_weryfikacji" }))
      .toMatchObject({ vatCountry: "PL", taxScheme: "PL" });
    expect(computeVat(settings("destination"), { grossGrosze: 9900, customerCountry: null, status: "nieustalony" }))
      .toMatchObject({ vatCountry: "PL" });
    // No rate configured for France: Polish rate, with the reason for the accountant.
    expect(computeVat(settings("destination"), { grossGrosze: 9900, customerCountry: "FR", status: "potwierdzony" }))
      .toMatchObject({ vatCountry: "PL", reason: expect.stringContaining("brak stawki") });
  });

  it("classifies sales", () => {
    expect(saleKind("PL")).toBe("krajowa");
    expect(saleKind("DE")).toBe("transgraniczna_ue");
    expect(saleKind("US")).toBe("poza_ue");
    expect(saleKind(null)).toBe("nieustalona");
  });

  it("counts the OSS threshold per year with manual sales and alert levels", () => {
    const sales = [
      { paidAt: "2026-03-01T10:00:00Z", customerCountry: "DE", grossGrosze: 9900, netAmount: 8319 },
      { paidAt: "2026-03-02T10:00:00Z", customerCountry: "AT", grossGrosze: 12300 },
      { paidAt: "2026-03-02T10:00:00Z", customerCountry: "PL", grossGrosze: 9900 },
      { paidAt: "2025-12-31T23:30:00Z", customerCountry: "DE", grossGrosze: 9900 }, // 2026 in Warsaw
    ];
    const t = thresholdForYear(2026, sales, [{ id: "1", year: 2026, netGrosze: 3_200_000, note: "" }]);
    expect(t.orders).toBe(3);
    expect(t.shopNetGrosze).toBe(8319 + 10000 + 8049);
    expect(t.estimatedNetGrosze).toBe(10000 + 8049);
    expect(t.totalNetGrosze).toBe(t.shopNetGrosze + 3_200_000);
    expect(t.level).toBe(75);
    expect(thresholdForYear(2025, sales, []).orders).toBe(0);
    expect(thresholdForYear(2026, [], [{ id: "1", year: 2026, netGrosze: 4_200_000, note: "" }]).level).toBe(100);
  });
});

describe("country evidence from payments", () => {
  it("Stripe: card country, billing address, wallet; BLIK means a Polish account", () => {
    expect(stripeEvidence({
      payment_method_details: { type: "card", card: { country: "PL", wallet: { type: "google_pay" } } },
      billing_details: { address: { country: "DE" } },
    } as never)).toEqual({ provider: "stripe", method: "card/google_pay", cardCountry: "PL", billingCountry: "DE", paymentCountry: null });
    expect(stripeEvidence({ payment_method_details: { type: "blik" }, billing_details: { address: null } } as never, "pl"))
      .toEqual({ provider: "stripe", method: "blik", cardCountry: null, billingCountry: "PL", paymentCountry: "PL" });
    expect(stripeEvidence(null)).toMatchObject({ provider: "stripe", cardCountry: null, billingCountry: null });
  });

  it("PayU: card BIN country and BLIK, never card numbers", () => {
    expect(payuEvidence(null, [{ payMethod: { value: "c" }, card: { cardData: { cardBinCountry: "DE", cardScheme: "MC" } } }]))
      .toEqual({ provider: "payu", method: "payu/card", cardCountry: "DE", billingCountry: null, paymentCountry: null });
    expect(payuEvidence({ payMethod: { type: "PBL" } }, [{ payMethod: { value: "blik" } }])).toMatchObject({ method: "payu/blik", paymentCountry: "PL" });
    expect(payuEvidence({ payMethod: { type: "PBL" } }, [])).toMatchObject({ method: "payu/PBL", paymentCountry: null });
  });
});

describe("market columns of an order", () => {
  it("are undefined for databases without migration 0020", () => {
    expect(marketFromRow({})).toBeUndefined();
    expect(marketFromRow({ customer_country: null, vat_rate: "19.00" })).toMatchObject({ customerCountry: null, vatRate: 19 });
  });
});

describe("market statistics and export", () => {
  const order = (id: string, country: string | null, paid: boolean, extra: Partial<StatsOrder> = {}): StatsOrder => ({
    id, createdAt: "2026-12-10T10:00:00Z", paid, amountGrosze: 9900, songGenerated: true, costUsd: 1,
    market: { customerCountry: country, paidAt: paid ? "2026-12-10T10:05:00Z" : null }, ...extra,
  });

  it("splits visits, songs, purchases and money per market", () => {
    const orders = [
      order("a", "PL", true), order("b", "DE", true, { market: { customerCountry: "DE", grossAmount: 9900, netAmount: 8319, vatAmount: 1581, paidAt: "2026-12-10T10:05:00Z" } }),
      order("c", "DE", false), order(null as never, null, false, { id: "d", songGenerated: false }),
    ];
    const visits = [{ ipCountry: "PL" }, { ipCountry: "DE" }, { ipCountry: "DE" }, { ipCountry: null }];
    const settings = { ...DEFAULT_MARKET_SETTINGS, adCosts: [{ id: "1", month: "2026-12", market: "DE" as const, grossGrosze: 5000, note: "" }] };
    const rows = computeMarketStats(orders, visits, settings, "2026-11-20T00:00:00Z", new Date("2026-12-11T00:00:00Z"));
    const de = rows.find((r) => r.market === "DE")!;
    expect(de).toMatchObject({ visits: 2, orders: 2, songs: 2, purchases: 1, conversion: 0.5, grossGrosze: 9900, netGrosze: 8319, vatGrosze: 1581, estimatedGrosze: 0 });
    expect(de.productionCostGrosze).toBe(740);
    expect(de.profitGrosze).toBe(8319 - 740 - 5000);
    const pl = rows.find((r) => r.market === "PL")!;
    expect(pl).toMatchObject({ purchases: 1, netGrosze: 8049, estimatedGrosze: 8049, adCostGrosze: null, profitGrosze: null });
    expect(rows.find((r) => r.market === "UNKNOWN")).toMatchObject({ visits: 1, orders: 1, songs: 0 });
    expect(rows.find((r) => r.market === "all")).toMatchObject({ visits: 4, purchases: 2, grossGrosze: 19800 });
  });

  it("exports paid orders of the range for the accountant", () => {
    const csv = vatExportCsv([order("a", "DE", true), order("b", "PL", false)], [{ id: "1", year: 2026, netGrosze: 12345, note: "=inne" }],
      "2026-12-01T00:00:00Z", "2027-01-01T00:00:00Z");
    const lines = csv.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]).toContain("kraj_klienta");
    expect(lines).toHaveLength(5);
    expect(lines[2]).toBe("");
    expect(lines[1]).toContain(";transgraniczna UE;DE;");
    expect(lines[1]).toContain(";99,00;");
    expect(lines[4]).toBe("2026;123,45;'=inne");
  });

  it("finds Warsaw midnight in winter and summer", () => {
    expect(warsawMidnight("2026-01-01")).toBe("2025-12-31T23:00:00.000Z");
    expect(warsawMidnight("2026-07-01")).toBe("2026-06-30T22:00:00.000Z");
  });
});
