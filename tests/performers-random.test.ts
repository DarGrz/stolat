import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import { RECIPIENT_PROFILES, selectPerformance } from "@/workflows/production/profiles";

describe("random performers", () => {
  it("a man gets a female lead (solo, with orchestra or a duet), a woman the other way round", () => {
    expect(RECIPIENT_PROFILES.przyjaciel.vocal).toBe("female");
    expect(RECIPIENT_PROFILES.tata.vocal).toBe("female");
    expect(RECIPIENT_PROFILES.przyjaciolka.vocal).toBe("male");
    expect(RECIPIENT_PROFILES.mama.vocal).toBe("male");
    expect(selectPerformance(randomUUID(), "female").lead).toBe("female");
  });

  it("draws all three kinds about equally and the same one for the same order", () => {
    const counts = { solo: 0, duet: 0, orchestra: 0 };
    for (let i = 0; i < 3000; i++) counts[selectPerformance(randomUUID(), "male").kind]++;
    for (const n of Object.values(counts)) expect(n).toBeGreaterThan(850);
    const id = randomUUID();
    expect(selectPerformance(id, "male")).toEqual(selectPerformance(id, "male"));
  });
});
