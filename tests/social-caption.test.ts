import { describe, expect, it } from "vitest";
import { socialCaption } from "@/lib/facebook-publication";

describe("social captions", () => {
  it("Instagram: occasion and name hashtags, link in bio", () => {
    const c = socialCaption("instagram", "Siostra Ewelina", "urodziny", "https://www.stolatci.pl");
    expect(c).toContain("link w bio");
    expect(c).toContain("#PiosenkaUrodzinowa");
    expect(c).toContain("#SiostraEwelina");
    expect(c).not.toContain("https://");
    const tags = c.match(/#\S+/g)!;
    expect(new Set(tags).size).toBe(tags.length);
    expect(tags.length).toBeLessThanOrEqual(30);
  });

  it("Facebook keeps the link", () => {
    expect(socialCaption("reel", "Ania", "imieniny", "https://www.stolatci.pl")).toContain("https://www.stolatci.pl");
  });
});
