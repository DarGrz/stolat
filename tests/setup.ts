import { vi } from "vitest";
import { seedAiConfig } from "./helpers/ai-config";

// Production code reads the AI configuration from Supabase; tests use the seed version.
vi.mock("@/lib/ai-config/store", () => ({
  aiConfigForOrder: async (order: { aiConfig?: { id: string; version: number } }) => {
    order.aiConfig ??= { id: "seed", version: 1 };
    return seedAiConfig();
  },
  getActiveAiConfig: async () => ({ id: "seed", version: 1, status: "active", config: seedAiConfig() }),
}));
