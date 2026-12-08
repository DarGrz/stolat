import { afterEach, describe, expect, it, vi } from "vitest";
import { payuAlongside, payuAlongsideProblems } from "@/lib/payment-session";

const ready = () => {
  vi.stubEnv("PAYU_ALONGSIDE", "true");
  vi.stubEnv("PAYMENT_PROVIDER", "");
  vi.stubEnv("PAYU_ENV", "");
  for (const k of ["POS_ID", "MD5_KEY", "CLIENT_ID", "CLIENT_SECRET"]) vi.stubEnv(`PAYU_${k}`, "x");
  vi.stubEnv("STRIPE_EMBEDDED", "true");
  vi.stubEnv("PAYMENTS_ENABLED", "true");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk");
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk");
};

afterEach(() => vi.unstubAllEnvs());

describe("PayU next to Stripe", () => {
  it("shows the button when everything is set", () => {
    ready();
    expect(payuAlongsideProblems()).toEqual([]);
    expect(payuAlongside()).toBe(true);
  });

  it("accepts a stray space or capital in PAYU_ALONGSIDE and the keys", () => {
    ready();
    vi.stubEnv("PAYU_ALONGSIDE", " TRUE ");
    vi.stubEnv("PAYU_POS_ID", "x ");
    expect(payuAlongside()).toBe(true);
  });

  it("names what is missing or wrong", () => {
    ready();
    delete process.env.PAYU_ALONGSIDE;
    expect(payuAlongsideProblems()).toEqual(["brak zmiennej PAYU_ALONGSIDE na tym serwerze"]);
    vi.stubEnv("PAYU_ALONGSIDE", '"true"');
    vi.stubEnv("PAYU_MD5_KEY", "");
    const problems = payuAlongsideProblems();
    expect(problems[0]).toContain('"\\"true\\""');
    expect(problems[1]).toBe("brak: PAYU_MD5_KEY");
    expect(payuAlongside()).toBe(false);
  });
});
