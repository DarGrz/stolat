import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiConfigSchema, fill, validateAiConfig } from "@/lib/ai-config/schema";
import { seedAiConfig } from "./helpers/ai-config";

// The global test setup mocks the store; this file tests the real one against a fake database.
vi.unmock("@/lib/ai-config/store");

const db = vi.hoisted(() => ({ rows: [] as Array<Record<string, unknown>>, rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const filters: Array<[string, unknown]> = [];
      const q = {
        select: () => q,
        eq: (col: string, val: unknown) => { filters.push([col, val]); return q; },
        maybeSingle: async () => ({ data: db.rows.find((r) => filters.every(([c, v]) => r[c] === v)) ?? null, error: null }),
      };
      return q;
    },
    rpc: db.rpc,
  }),
}));

import { activateAiConfigVersion, aiConfigForOrder } from "@/lib/ai-config/store";

const row = (id: string, version: number, status: string, config: unknown) => ({
  id, version, status, note: null, config, created_by: "t", created_at: "2026-12-01", activated_by: null, activated_at: null,
});

describe("AI configuration validation", () => {
  it("accepts the migrated version 1", () => {
    expect(validateAiConfig(seedAiConfig()).ok).toBe(true);
  });

  it("shows no people in the scene pictures unless switched on", () => {
    const { production } = aiConfigSchema.parse(seedAiConfig());
    expect(production.scenePeople).toBe(false);
  });

  it("rejects a template that lost its order data", () => {
    const cfg = seedAiConfig();
    cfg.card.horizontal.intro = "Show the performers.";
    const r = validateAiConfig(cfg);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join(" ")).toContain("card.horizontal.intro: brakuje zmiennej {{performers}}");
  });

  it("rejects unknown placeholders, empty prompts and out-of-range parameters", () => {
    const cfg = seedAiConfig();
    cfg.card.noLogos = "No logos {{brand}}.";
    cfg.lyrics.system = "";
    cfg.production.clipSeconds16x9 = 40;
    const r = validateAiConfig(cfg);
    expect(r.ok).toBe(false);
    const all = !r.ok ? r.errors.join(" ") : "";
    expect(all).toContain("nieznana zmienna {{brand}}");
    expect(all).toContain("lyrics.system");
    expect(all).toContain("production.clipSeconds16x9");
  });

  it("fills placeholders and refuses missing values", () => {
    expect(fill("dla {{name}}!", { name: "Oli" })).toBe("dla Oli!");
    expect(() => fill("{{name}}", {})).toThrow("{{name}}");
  });
});

describe("order snapshot", () => {
  beforeEach(() => {
    const v1 = seedAiConfig();
    const v2 = seedAiConfig();
    v2.lyrics.system = "WERSJA 2";
    db.rows = [row("11111111-1111-1111-1111-111111111111", 1, "inactive", v1), row("22222222-2222-2222-2222-222222222222", 2, "active", v2)];
  });

  it("snapshots the active version at the first step and keeps it for retries", async () => {
    const order = { id: "o" } as never as { aiConfig?: { id: string; version: number } };
    const first = await aiConfigForOrder(order as never);
    expect(order.aiConfig).toEqual({ id: "22222222-2222-2222-2222-222222222222", version: 2 });
    expect(first.lyrics.system).toBe("WERSJA 2");

    // Version 1 becomes active again: the order still uses its own version.
    db.rows[0].status = "active";
    db.rows[1].status = "inactive";
    expect((await aiConfigForOrder(order as never)).lyrics.system).toBe("WERSJA 2");
  });

  it("an order started earlier uses the version it recorded", async () => {
    const order = { aiConfig: { id: "11111111-1111-1111-1111-111111111111", version: 1 } };
    expect((await aiConfigForOrder(order as never)).lyrics.system).toBe(seedAiConfig().lyrics.system);
  });

  it("refuses to activate a stored version that no longer validates", async () => {
    const broken = seedAiConfig() as unknown as Record<string, unknown>;
    delete broken.music;
    db.rows.push(row("33333333-3333-3333-3333-333333333333", 3, "inactive", broken));
    await expect(activateAiConfigVersion("33333333-3333-3333-3333-333333333333", "admin")).rejects.toThrow("nieprawidłowa");
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
