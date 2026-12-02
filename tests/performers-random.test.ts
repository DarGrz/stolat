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

  it("is always one person of the opposite sex: a handsome man for a woman, a beautiful woman for a man", () => {
    expect(selectPerformance(randomUUID(), RECIPIENT_PROFILES.mama.vocal)).toEqual({ kind: "solo", lead: "male" });
    expect(selectPerformance(randomUUID(), RECIPIENT_PROFILES.tata.vocal)).toEqual({ kind: "solo", lead: "female" });
  });
});
