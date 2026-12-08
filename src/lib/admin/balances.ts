import Stripe from "stripe";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { accessToken, payuConfig } from "@/services/payments/payu";
import { payuAlongsideProblems } from "@/lib/payment-session";

/** One provider's account as shown in the panel. */
export interface Balance {
  name: string;
  /** What is left (or what was spent, where the provider has no balance API). */
  value?: string;
  detail?: string;
  /** Running low: production may stop soon. */
  low?: boolean;
  /** Why the balance could not be read (no key, provider error). */
  error?: string;
  /** Where to top up or see more. */
  url?: string;
}

const TIMEOUT = 8_000;
const pln = (grosze: number) => `${(grosze / 100).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Never throws: a failing provider shows its error, the others still show. */
async function safe(name: string, url: string, read: () => Promise<Omit<Balance, "name" | "url">>): Promise<Balance> {
  try {
    return { name, url, ...(await read()) };
  } catch (err) {
    return { name, url, error: err instanceof Error ? err.message.slice(0, 160) : "Nie udało się odczytać." };
  }
}

async function getJson(url: string, headers: Record<string, string>): Promise<unknown> {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Kie (music): credits left. */
function kie() {
  return safe("Kie (muzyka)", "https://kie.ai/billing", async () => {
    const key = process.env.KIE_API_KEY;
    if (!key) return { error: "Brak klucza KIE_API_KEY." };
    const body = (await getJson("https://api.kie.ai/api/v1/chat/credit", { Authorization: `Bearer ${key}` })) as { data?: number; msg?: string };
    if (typeof body.data !== "number") throw new Error(body.msg || "Nieznana odpowiedź.");
    return { value: `${body.data.toLocaleString("pl-PL")} kredytów`, low: body.data < 300 };
  });
}

/** sunoapi.org (first backup for Kie): credits left (12.5 per song). */
function sunoApi() {
  return safe("sunoapi.org (muzyka zapas 1)", "https://sunoapi.org/", async () => {
    const key = process.env.SUNO_ORG_API_KEY?.trim();
    if (!key) return { error: "Brak klucza SUNO_ORG_API_KEY." };
    const body = (await getJson("https://api.sunoapi.org/api/v1/generate/credit", { Authorization: `Bearer ${key}` })) as { code?: number; data?: number; msg?: string };
    if (typeof body.data !== "number") throw new Error(body.msg || "Nieznana odpowiedź.");
    return { value: `${body.data.toLocaleString("pl-PL")} kredytów`, detail: `ok. ${Math.floor(body.data / 12.5)} piosenek`, low: body.data < 150 };
  });
}

/** MusicAPI.ai (backup music): credits left (20 per song with two variants). */
function musicApi() {
  return safe("MusicAPI (muzyka zapas 2)", "https://musicapi.ai/dashboard", async () => {
    const key = process.env.MUSICAPI_AI_KEY?.trim();
    if (!key) return { error: "Brak klucza MUSICAPI_AI_KEY." };
    const body = (await getJson("https://api.musicapi.ai/api/v1/get-credits", { Authorization: `Bearer ${key}` })) as { credits?: number; extra_credits?: number };
    if (typeof body.credits !== "number") throw new Error("Nieznana odpowiedź.");
    const total = body.credits + (body.extra_credits ?? 0);
    return { value: `${total.toLocaleString("pl-PL")} kredytów`, detail: `ok. ${Math.floor(total / 20)} piosenek`, low: total < 200 };
  });
}

/** fal.ai: prepaid balance. */
function fal() {
  return safe("fal.ai", "https://fal.ai/dashboard/billing", async () => {
    const key = process.env.FALAI_API_KEY || process.env.FAL_KEY;
    if (!key) return { error: "Brak klucza FALAI_API_KEY." };
    const body = (await getJson("https://api.fal.ai/v1/account/billing?expand=credits", { Authorization: `Key ${key}` })) as { credits?: { current_balance?: number; currency?: string } };
    const balance = body.credits?.current_balance;
    if (typeof balance !== "number") throw new Error("Nieznana odpowiedź.");
    const currency = body.credits?.currency;
    return { value: currency && currency !== "USD" ? `${balance} ${currency}` : usd(balance), low: balance < 5 };
  });
}

/** ElevenLabs: credits left of the plan's limit this period. */
function elevenLabs() {
  return safe("ElevenLabs", "https://elevenlabs.io/app/subscription", async () => {
    const key = process.env.ELEVENLABS_API_KEY;
    if (!key) return { error: "Brak klucza ELEVENLABS_API_KEY." };
    const s = (await getJson("https://api.elevenlabs.io/v1/user/subscription", { "xi-api-key": key })) as {
      tier?: string; character_count?: number; character_limit?: number; next_character_count_reset_unix?: number;
    };
    if (typeof s.character_count !== "number" || typeof s.character_limit !== "number") throw new Error("Nieznana odpowiedź.");
    const left = s.character_limit - s.character_count;
    const reset = s.next_character_count_reset_unix ? new Date(s.next_character_count_reset_unix * 1000).toLocaleDateString("pl-PL") : undefined;
    return {
      value: `${left.toLocaleString("pl-PL")} kredytów`,
      detail: `plan ${s.tier ?? "?"}: zużyto ${s.character_count.toLocaleString("pl-PL")} z ${s.character_limit.toLocaleString("pl-PL")}${reset ? `, odnowienie ${reset}` : ""}`,
      low: s.character_limit > 0 && left / s.character_limit < 0.1,
    };
  });
}

/** Stripe: money available for payout and still on its way. */
function stripe() {
  return safe("Stripe", "https://dashboard.stripe.com/balance", async () => {
    const secret = process.env.STRIPE_SECRET_KEY || process.env.NEXT_STRIPE_KEY;
    if (!secret) return { error: "Brak klucza Stripe." };
    const b = await new Stripe(secret, { timeout: TIMEOUT }).balance.retrieve();
    const sum = (list: Array<{ amount: number; currency: string }>) => list.filter((x) => x.currency === "pln").reduce((s, x) => s + x.amount, 0);
    return { value: pln(sum(b.available)), detail: `w drodze: ${pln(sum(b.pending))}` };
  });
}

/** PayU: the shop's balance (needs the shop id from the PayU panel). */
function payu() {
  return safe("PayU", "https://merch-prod.payu.com/", async () => {
    const cfg = payuConfig();
    const shopId = process.env.PAYU_SHOP_ID;
    if (!cfg) return { error: "Brak kluczy PayU." };
    if (!shopId) return { error: "Dodaj PAYU_SHOP_ID (Panel PayU → Moje sklepy → ID sklepu)." };
    const token = await accessToken(cfg);
    const shop = (await getJson(`${cfg.baseUrl}/api/v2_1/shops/${encodeURIComponent(shopId)}`, { Authorization: `Bearer ${token}` })) as {
      balance?: { total?: string | number; available?: string | number };
    };
    if (!shop.balance) throw new Error("Nieznana odpowiedź.");
    return { value: pln(Number(shop.balance.available ?? 0)), detail: `razem z blokadą: ${pln(Number(shop.balance.total ?? 0))}` };
  });
}

/**
 * The PayU button on the order page: on, or why not (a missing or mistyped setting on this
 * server), and whether PayU accepts the keys (a sign-in with them).
 */
function payuButton() {
  return safe("PayU w zamówieniu", "https://vercel.com/", async () => {
    const problems = payuAlongsideProblems();
    const cfg = payuConfig();
    let signIn = "";
    if (cfg) {
      try {
        await accessToken(cfg);
        signIn = "PayU przyjmuje klucze";
      } catch (err) {
        problems.push(`PayU odrzuca klucze (${err instanceof Error ? err.message.slice(0, 80) : "błąd"})`);
      }
    }
    return problems.length
      ? { value: "Przycisk PayU ukryty", detail: problems.join(" · "), low: true }
      : { value: "Przycisk PayU widoczny", detail: signIn || undefined };
  });
}

/**
 * OpenAI and Gemini have no balance API: what our films cost there, from each order's cost
 * log (today and this month).
 */
async function spend(): Promise<Balance[]> {
  const providers = [
    { key: "openai", name: "OpenAI (wydane)", url: "https://platform.openai.com/settings/organization/billing/overview" },
    { key: "gemini", name: "Gemini (wydane)", url: "https://aistudio.google.com/usage" },
  ] as const;
  const db = getSupabaseAdmin();
  if (!db) return providers.map((p) => ({ name: p.name, url: p.url, error: "Brak bazy danych." }));
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const { data, error } = await db.from("productions").select("costs:parameters_json->costs").gte("updated_at", monthStart).limit(5000);
  if (error || !data) return providers.map((p) => ({ name: p.name, url: p.url, error: "Nie udało się odczytać kosztów." }));
  const items = (data as unknown as Array<{ costs?: { items?: Array<{ provider: string; usd: number; at: string }> } | null }>)
    .flatMap((row) => row.costs?.items ?? []);
  return providers.map((p) => {
    const mine = items.filter((i) => i.provider === p.key);
    const total = (from: string) => mine.filter((i) => i.at >= from).reduce((s, i) => s + i.usd, 0);
    return { name: p.name, url: p.url, value: `${usd(total(monthStart))} w tym miesiącu`, detail: `dziś ${usd(total(dayStart))} · saldo tylko na stronie dostawcy` };
  });
}

/** Every provider's account, read in parallel (each at most a few seconds). */
export async function readBalances(): Promise<Balance[]> {
  const [accounts, spent] = await Promise.all([Promise.all([kie(), sunoApi(), musicApi(), fal(), elevenLabs(), stripe(), payu(), payuButton()]), spend()]);
  return [...accounts, ...spent];
}
