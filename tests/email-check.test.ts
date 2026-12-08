import { describe, expect, it } from "vitest";
import { suggestDomain, suggestEmail } from "@/lib/email/typos";
import { emailDomainAcceptsMail } from "@/lib/email/domain-check";

describe("e-mail typos", () => {
  it.each([
    ["jan@gmial.com", "jan@gmail.com"], ["jan@gmai.com", "jan@gmail.com"], ["jan@gmail.pl", "jan@gmail.com"],
    ["jan@gmail.con", "jan@gmail.com"], ["Jan@GMIAL.COM", "Jan@gmail.com"],
    ["ala@wp.pl.pl", "ala@wp.pl"], ["ala@wp.p", "ala@wp.pl"], ["ala@onet.pll", "ala@onet.pl"],
    ["ala@intreia.pl", "ala@interia.pl"], ["ala@o2.pl.", "ala@o2.pl"], ["ala@hotmial.com", "ala@hotmail.com"],
    ["ala@outlok.com", "ala@outlook.com"], ["ala@yaho.com", "ala@yahoo.com"], ["jan@gmajl.pl", "jan@gmail.com"], ["ala@intera.eu", "ala@interia.eu"],
  ])("%s → %s", (typed, fixed) => {
    expect(suggestEmail(typed)).toBe(fixed);
  });

  it.each(["jan@gmail.com", "ala@wp.pl", "ala@op.pl", "ala@o2.pl", "ala@onet.pl", "ala@poczta.onet.pl",
    "Jan@GMAIL.COM", "biuro@firma-kowalski.pl", "ja@stolatci.pl", "ala@interia.eu", "niepelny", "ala@"])("%s: no suggestion", (email) => {
    expect(suggestEmail(email)).toBeNull();
  });

  it("does not turn one short real domain into another", () => {
    expect(suggestDomain("vp.pl")).toBeNull();
    expect(suggestDomain("go2.pl")).toBeNull();
  });
});

describe("e-mail domain (DNS)", () => {
  it("accepts a domain with mail and rejects one that does not exist", async () => {
    expect(await emailDomainAcceptsMail("jan@gmail.com")).toBe(true);
    expect(await emailDomainAcceptsMail("jan@gmajl-nie-istnieje-xyz-12345.pl")).toBe(false);
  }, 10_000);
});
