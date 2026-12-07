import { describe, expect, it } from "vitest";
import { genderOf } from "@/lib/names";
import { recipientProfile } from "@/workflows/production/profiles";
import { seedAiConfig } from "./helpers/ai-config";

const cfg = seedAiConfig();

describe("Żona and Mąż apart from Partnerka and Partner", () => {
  it("a wife and a husband are sung to as a spouse, never as a partner", () => {
    const zona = recipientProfile(cfg, "zona");
    expect(zona.relation).toBe("żona zamawiającego");
    expect(zona.perspective).toMatch(/nigdy „partnerka”/);
    expect(zona.vocal).toBe("male");
    const maz = recipientProfile(cfg, "maz");
    expect(maz.relation).toBe("mąż zamawiającej");
    expect(maz.vocal).toBe("female");
    expect(genderOf("zona")).toBe("female");
    expect(genderOf("maz")).toBe("male");
  });

  it("a partner is not called a spouse", () => {
    expect(recipientProfile(cfg, "partnerka").relation).toMatch(/nie żona/);
    expect(recipientProfile(cfg, "partner").relation).toMatch(/nie mąż/);
  });
});
