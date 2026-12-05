import { describe, expect, it } from "vitest";
import { lookupName, nameKey } from "@/lib/names";
import { POLISH_NAMES } from "@/lib/names/polish-names";

describe("lookupName", () => {
  it("reads a name typed in its 'dla kogo' form", () => {
    expect(lookupName("Krzyśka", "male")).toMatchObject({ nominative: "Krzysiek", genitive: "Krzyśka", vocative: "Krzysiu" });
    expect(lookupName("Tomka", "male")?.nominative).toBe("Tomek");
  });

  it("ignores missing Polish letters and letter case", () => {
    expect(lookupName("kaski", "female")?.nominative).toBe("Kaśka");
    expect(lookupName("KRZYSKA", "male")?.nominative).toBe("Krzysiek");
    expect(lookupName("lukasz", "male")?.nominative).toBe("Łukasz");
    expect(lookupName("Ali", "female")?.nominative).toBe("Ala");
  });

  it("uses the chosen gender to tell names apart", () => {
    expect(lookupName("Dominika", "female")?.nominative).toBe("Dominika");
    expect(lookupName("Dominika", "male")?.nominative).toBe("Dominik");
    expect(lookupName("Kuba", "male")).toMatchObject({ nominative: "Kuba", genitive: "Kuby" });
    // A name of the other gender typed as itself is still declined.
    expect(lookupName("Kuba", "female")).toMatchObject({ nominative: "Kuba", genitive: "Kuby" });
  });

  it("leaves unknown names and several names alone", () => {
    expect(lookupName("Brajan", "male")).toBeNull();
    expect(lookupName("Ania i Tomek", "female")).toBeNull();
  });

  it("has no duplicated nominatives within a gender", () => {
    const seen = new Set<string>();
    for (const n of POLISH_NAMES) {
      const key = `${n.gender}:${nameKey(n.nominative)}`;
      expect(seen.has(key), key).toBe(false);
      seen.add(key);
    }
  });
});
