import { afterEach, describe, expect, it, vi } from "vitest";

describe("canonical site URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses www for the StoLatCi domain even when configured without it", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://stolatci.pl/");
    vi.resetModules();
    expect((await import("@/lib/config")).APP_CONFIG.siteUrl).toBe("https://www.stolatci.pl");
  });

  it("leaves local and preview domains unchanged", async () => {
    for (const url of ["http://localhost:3000", "https://preview.example.com"]) {
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", url);
      vi.resetModules();
      expect((await import("@/lib/config")).APP_CONFIG.siteUrl).toBe(url);
    }
  });
});
