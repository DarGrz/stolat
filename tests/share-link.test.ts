import { beforeAll, describe, expect, it } from "vitest";
import { filmUrl, orderIdFromShareCode, shareCode, shareMessage, whatsappHref } from "@/lib/share-link";

const id = "92ade0b9-ae67-43e3-bf13-96a7944dc60a";

beforeAll(() => {
  process.env.SHARE_LINK_SECRET = "test-secret";
});

describe("film share links", () => {
  it("round-trips the order id through a short signed code", () => {
    const code = shareCode(id);
    expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(orderIdFromShareCode(code)).toBe(id);
  });

  it("rejects tampered, foreign or malformed codes", () => {
    const code = shareCode(id);
    const flipped = code.slice(0, 31) + (code[31] === "A" ? "B" : "A");
    expect(orderIdFromShareCode(flipped)).toBeNull();
    const other = shareCode("04f2e0da-8262-4789-b04f-66c7b43df999");
    expect(orderIdFromShareCode(code.slice(0, 22) + other.slice(22))).toBeNull();
    expect(orderIdFromShareCode("abc")).toBeNull();
    expect(orderIdFromShareCode(`${code}x`)).toBeNull();
  });

  it("writes the wishes with the occasion, the song title, the link and the sender", () => {
    const text = shareMessage({
      id,
      recipientName: "Maria",
      cardLines: { recipient: "dla Marii", occasion: "z okazji imienin", sender: "od całej rodziny" },
      lyricsResult: { title: "Mario, mamo, kochamy!" } as never,
    });
    expect(text).toBe([
      "Wszystkiego najlepszego z okazji imienin! 🎉",
      "Mamy dla Ciebie piosenkę z teledyskiem: „Mario, mamo, kochamy!” 🎶",
      filmUrl(id),
      "– Od całej rodziny",
    ].join("\n"));
    expect(text).not.toMatch(/zł|29/);
  });

  it("falls back to plain wishes without card lines", () => {
    const text = shareMessage({ id, recipientName: "Ewa", cardLines: undefined, lyricsResult: undefined });
    expect(text.split("\n")).toEqual(["Wszystkiego najlepszego! 🎉", "Mamy dla Ciebie piosenkę z teledyskiem 🎶", filmUrl(id)]);
    expect(whatsappHref(text)).toMatch(/^https:\/\/wa\.me\/\?text=Wszystkiego/);
  });
});
