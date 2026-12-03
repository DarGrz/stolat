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

  it("gifts have no singers", () => {
    expect(performanceForMotif("tort", "mama")).toBeUndefined();
    expect(performanceForMotif(undefined, "mama")).toBeUndefined();
  });
});
