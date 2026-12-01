import { readFileSync } from "fs";
import path from "path";
import { validateAiConfig, type AiConfig } from "@/lib/ai-config/schema";

/** Version 1 of the AI configuration (the seed of migration 0011), validated. */
export function seedAiConfig(): AiConfig {
  const raw = JSON.parse(readFileSync(path.join(process.cwd(), "supabase/seed/ai-config-v1.json"), "utf8"));
  const checked = validateAiConfig(raw);
  if (!checked.ok) throw new Error(checked.errors.join("\n"));
  return checked.config;
}
