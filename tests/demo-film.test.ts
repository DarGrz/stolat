import { describe, expect, it } from "vitest";
import { demoFilmFor, demoScenesB, DEMO_SCENES_TESTED } from "@/lib/demo-film";

describe("demo film", () => {
  it("picks the gift film", () => {
    expect(demoFilmFor("roze", false, "urodziny")).toBe("roze");
    expect(demoFilmFor("tort", false, "urodziny")).toBe("tort");
    expect(demoFilmFor("mikolaj", true, "inna")).toBe("mikolaj");
    expect(DEMO_SCENES_TESTED.has("choinka")).toBe(false);
  });
  it("splits orders about half and half, always the same way", () => {
    const ids = Array.from({ length: 1000 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const b = ids.filter(demoScenesB).length;
    expect(b).toBeGreaterThan(430);
    expect(b).toBeLessThan(570);
    expect(demoScenesB(ids[7])).toBe(demoScenesB(ids[7]));
  });
});
