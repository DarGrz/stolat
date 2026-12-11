import { describe, expect, it } from "vitest";
import { autoSongMood } from "@/lib/song-mood";

describe("autoSongMood", () => {
  it("cheerful by default", () => {
    for (const o of [undefined, "", "Urodziny", "imieniny", "Święta", "Dzień Matki"]) expect(autoSongMood(o)).toBe("wesola");
  });
  it("a ballad for a couple or an apology", () => {
    for (const o of ["Rocznica", "Walentynki", "Przeprosiny", "rocznica ślubu"]) expect(autoSongMood(o)).toBe("wzruszajaca");
  });
  it("festive for a wedding or a big celebration", () => {
    for (const o of ["Ślub", "Wesele", "Komunia", "Emerytura"]) expect(autoSongMood(o)).toBe("uroczysta");
  });
});
