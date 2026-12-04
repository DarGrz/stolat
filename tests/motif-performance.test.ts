import { describe, expect, it } from "vitest";
import { performanceForMotif } from "@/lib/motif-performance";

describe("singers chosen in the form", () => {
  it("a man, a woman or a band led by the opposite sex of the recipient", () => {
    expect(performanceForMotif("mezczyzna", "mama")).toEqual({ kind: "solo", lead: "male" });
    expect(performanceForMotif("kobieta", "tata")).toEqual({ kind: "solo", lead: "female" });
    expect(performanceForMotif("duet", "mama")).toEqual({ kind: "duet", lead: "male" });
    expect(performanceForMotif("zespol", "mama")).toEqual({ kind: "orchestra", lead: "male" });
    expect(performanceForMotif("zespol", "tata")).toEqual({ kind: "orchestra", lead: "female" });
  });

  it("musicians: bands led by the opposite sex, the accordion king and the cat sing alone", () => {
    expect(performanceForMotif("orkiestra_deta", "mama")).toEqual({ kind: "orchestra", lead: "male", ensemble: "orkiestra_deta" });
    expect(performanceForMotif("gorale", "tata")).toEqual({ kind: "orchestra", lead: "female", ensemble: "gorale" });
    expect(performanceForMotif("akordeon", "tata")).toEqual({ kind: "solo", lead: "male", ensemble: "akordeon" });
    expect(performanceForMotif("kot", "mama")).toEqual({ kind: "solo", lead: "male", ensemble: "kot" });
    expect(performanceForMotif("mikolaj", "tata")).toEqual({ kind: "solo", lead: "male", ensemble: "mikolaj" });
  });

  it("gifts have no singers", () => {
    expect(performanceForMotif("tort", "mama")).toBeUndefined();
    expect(performanceForMotif(undefined, "mama")).toBeUndefined();
  });
});

describe("Święty Mikołaj", () => {
  it("is free", async () => {
    const { orderPriceGrosze, APP_CONFIG } = await import("@/lib/config");
    expect(orderPriceGrosze("mikolaj")).toBe(APP_CONFIG.priceGrosze);
  });
});

describe("Christmas motifs", () => {
  it("are offered only in December (Warsaw time) and cost nothing", async () => {
    const { isChristmasSeason, orderPriceGrosze, APP_CONFIG } = await import("@/lib/config");
    expect(isChristmasSeason(new Date("2026-12-01T00:30:00+01:00"))).toBe(true);
    expect(isChristmasSeason(new Date("2026-12-31T23:30:00+01:00"))).toBe(true);
    expect(isChristmasSeason(new Date("2027-01-01T00:30:00+01:00"))).toBe(false);
    expect(isChristmasSeason(new Date("2026-11-30T23:30:00+01:00"))).toBe(false);
    for (const m of ["choinka", "mikolaj", "trzej_krolowie"]) expect(orderPriceGrosze(m)).toBe(APP_CONFIG.priceGrosze);
  });
  it("the Three Kings are always all three", async () => {
    const { ENSEMBLES } = await import("@/lib/ensembles");
    expect(ENSEMBLES.trzej_krolowie.count).toBe(3);
    expect(performanceForMotif("trzej_krolowie", "mama")).toEqual({ kind: "orchestra", lead: "male", ensemble: "trzej_krolowie" });
  });
});
