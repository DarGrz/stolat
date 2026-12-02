import { describe, expect, it } from "vitest";
import { parseEntry, sourceLabel } from "@/lib/attribution";

const own = "www.stolatci.pl";

describe("order source", () => {
  it("reads UTM tags first", () => {
    const v = parseEntry({ search: "?utm_source=Facebook&utm_medium=paid_social&utm_campaign=lato", referrer: "https://l.facebook.com/", landing: "/" }, own);
    expect(v).toMatchObject({ source: "facebook", medium: "paid_social", campaign: "lato", referrer: "l.facebook.com", landing: "/" });
    expect(sourceLabel(v)).toBe("facebook · paid_social · lato");
  });

  it("recognises ad clicks and known sites without UTM", () => {
    expect(parseEntry({ search: "?gclid=abc" }, own)).toMatchObject({ source: "google", medium: "reklama" });
    expect(parseEntry({ search: "?fbclid=xyz", referrer: "https://m.facebook.com/" }, own)).toMatchObject({ source: "facebook", medium: "link" });
    expect(parseEntry({ referrer: "https://www.google.com/" }, own)).toMatchObject({ source: "google", medium: "organicznie" });
    expect(parseEntry({ referrer: "https://www.youtube.com/" }, own)).toMatchObject({ source: "youtube" });
    expect(parseEntry({ referrer: "https://forum.example.pl/watek" }, own)).toMatchObject({ source: "forum.example.pl", medium: "organicznie" });
  });

  it("counts our own pages and no referrer as direct", () => {
    expect(parseEntry({ referrer: "https://stolatci.pl/faq" }, own)).toMatchObject({ source: "bezpośrednio", referrer: undefined });
    expect(parseEntry(undefined, own)).toMatchObject({ source: "bezpośrednio" });
    expect(sourceLabel(undefined)).toBe("nieznane");
  });
});
