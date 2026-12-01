import { describe, expect, it } from "vitest";
import { findProfanity, hasProfanity } from "@/lib/moderation/profanity";

describe("Polish profanity detector", () => {
  it.each([
    "ty kurwo", "KURWA mać", "kurw4", "k@rwa", "k.u.r.w.a", "k u r w a", "k*rwa", "ch#j", "chuj ci w dupę",
    "zajebisty facet", "wypierdalaj", "spierdalaj", "pojebany", "pierdolę to", "pizda", "gówno", "gowno",
    "srać na to", "kutas", "dziwka", "jebać", "huj", "skurwysyn", "ruchać",
  ])("flags %s", (text) => {
    expect(hasProfanity(text)).toBe(true);
  });

  it.each([
    "Wszystkiego najlepszego, kochana ciociu Aniu!", "Jeremi kocha jeżdżenie rowerem i pedałuje codziennie",
    "suknia balowa, sukienka, suczka Luna", "Jerzy, Jeremiasz, Jędrek", "huśtawka, chusteczka, chudy",
    "dziadek Zdzisław i dziewczynka", "duplikat, dupleks", "cipriano", "skurczybyk", "piernik i pierogi",
    "prezent od rodziny Kurowskich", "sraczka", "Ruchliwa ulica", "szkuta", "fiolet i figa",
    "Piotr z Sopotu", "o 15:30 w Łodzi", "kocha psy, koty i @instagram", "kawa za 5$",
  ])("leaves %s alone", (text) => {
    expect(findProfanity(text)).toEqual([]);
  });
});

describe("lyrics validation", () => {
  it("rejects vulgar lyrics so they are generated again", async () => {
    const { validateOpenAILyrics } = await import("@/services/openai/openai-service");
    const errors = validateOpenAILyrics("[Chorus]\nAnno, ty kurwa\n", "Anna", []);
    expect(errors.some((e) => e.includes("wulgaryzmy"))).toBe(true);
  });
});
