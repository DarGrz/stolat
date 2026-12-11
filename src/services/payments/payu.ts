import { createHash, timingSafeEqual } from "crypto";

/**
 * PayU REST API (Checkout): the customer pays on PayU's page (bank transfers, and BLIK and
 * cards once the shop is fully activated). Keys stay in environment variables.
 * PAYU_ENV=sandbox uses PayU's test environment; without own sandbox keys it uses the public
 * test point of sale published in PayU's documentation (no real money).
 */

const PUBLIC_SANDBOX = { posId: "300746", md5Key: "b6ca15b0d1020e8094d9b5f8d163db54", clientId: "300746", clientSecret: "2ee86a66e5d97e3fadc400c9f19b065d" };

export interface PayUConfig {
  baseUrl: string;
  posId: string;
  md5Key: string;
  clientId: string;
  clientSecret: string;
  sandbox: boolean;
}

export function payuConfig(): PayUConfig | null {
  const sandbox = process.env.PAYU_ENV?.trim() === "sandbox";
  const keys = sandbox && !process.env.PAYU_SANDBOX_POS_ID
    ? PUBLIC_SANDBOX
    : {
        posId: (sandbox ? process.env.PAYU_SANDBOX_POS_ID : process.env.PAYU_POS_ID) ?? "",
        md5Key: (sandbox ? process.env.PAYU_SANDBOX_MD5_KEY : process.env.PAYU_MD5_KEY) ?? "",
        clientId: (sandbox ? process.env.PAYU_SANDBOX_CLIENT_ID : process.env.PAYU_CLIENT_ID) ?? "",
        clientSecret: (sandbox ? process.env.PAYU_SANDBOX_CLIENT_SECRET : process.env.PAYU_CLIENT_SECRET) ?? "",
      };
  for (const k of ["posId", "md5Key", "clientId", "clientSecret"] as const) keys[k] = keys[k].trim();
  if (!keys.posId || !keys.md5Key || !keys.clientId || !keys.clientSecret) return null;
  return { ...keys, sandbox, baseUrl: sandbox ? "https://secure.snd.payu.com" : "https://secure.payu.com" };
}

let cachedToken: { key: string; token: string; expiresAt: number } | null = null;

export async function accessToken(cfg: PayUConfig): Promise<string> {
  const key = `${cfg.baseUrl}:${cfg.clientId}`;
  if (cachedToken?.key === key && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.token;
  const res = await fetch(`${cfg.baseUrl}/pl/standard/user/oauth/authorize`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: cfg.clientId, client_secret: cfg.clientSecret }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !data.access_token) throw new Error(`PayU: logowanie nie powiodło się (HTTP ${res.status}) ${data.error_description ?? ""}`.trim());
  cachedToken = { key, token: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 600) * 1000 };
  return data.access_token;
}

export async function createPayUOrder(cfg: PayUConfig, input: {
  extOrderId: string;
  totalAmount: number;
  description: string;
  /** The lines of the order (the song, and an extra); together they make totalAmount. */
  products: Array<{ name: string; unitPrice: number }>;
  email: string;
  customerIp: string;
  notifyUrl: string;
  continueUrl: string;
}): Promise<{ orderId: string; redirectUri: string }> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.baseUrl}/api/v2_1/orders`, {
    method: "POST",
    // PayU answers 302 with JSON; following it would return the payment page HTML.
    redirect: "manual",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      notifyUrl: input.notifyUrl,
      continueUrl: input.continueUrl,
      customerIp: input.customerIp,
      merchantPosId: cfg.posId,
      description: input.description.slice(0, 4000),
      currencyCode: "PLN",
      totalAmount: String(input.totalAmount),
      extOrderId: input.extOrderId,
      buyer: { email: input.email, language: "pl" },
      products: input.products.map((p) => ({ name: p.name.slice(0, 255), unitPrice: String(p.unitPrice), quantity: "1" })),
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as { status?: { statusCode?: string; statusDesc?: string }; redirectUri?: string; orderId?: string };
  if (data.status?.statusCode !== "SUCCESS" || !data.redirectUri || !data.orderId) {
    throw new Error(`PayU: nie udało się utworzyć płatności (HTTP ${res.status}, ${data.status?.statusCode ?? "brak statusu"} ${data.status?.statusDesc ?? ""})`.trim());
  }
  return { orderId: data.orderId, redirectUri: data.redirectUri };
}

export type PayUStatus = "NEW" | "PENDING" | "WAITING_FOR_CONFIRMATION" | "COMPLETED" | "CANCELED";

export interface PayUOrder {
  orderId: string;
  extOrderId?: string;
  merchantPosId?: string;
  totalAmount: string;
  currencyCode: string;
  status: PayUStatus;
  /** How the customer paid ("PBL" pay-by-link, "CARD_TOKEN", "INSTALLMENTS"…), when PayU says. */
  payMethod?: { type?: string };
}

/**
 * One payment attempt of a PayU order, as /transactions returns it. Only the fields we read:
 * the method ("blik", "c" for cards, bank codes…) and, for cards, the issuing country.
 * Card numbers are never read or kept.
 */
export interface PayUTransaction {
  payMethod?: { value?: string };
  paymentFlow?: string;
  card?: { cardData?: { cardBinCountry?: string; cardScheme?: string } };
}

/** The payment attempts of a PayU order (empty when PayU has none or does not answer). */
export async function retrievePayUTransactions(cfg: PayUConfig, orderId: string): Promise<PayUTransaction[]> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.baseUrl}/api/v2_1/orders/${encodeURIComponent(orderId)}/transactions`, {
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return [];
  const data = (await res.json().catch(() => ({}))) as { transactions?: PayUTransaction[] };
  return Array.isArray(data.transactions) ? data.transactions : [];
}

export async function retrievePayUOrder(cfg: PayUConfig, orderId: string): Promise<PayUOrder | null> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.baseUrl}/api/v2_1/orders/${encodeURIComponent(orderId)}`, {
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`PayU: nie udało się pobrać płatności (HTTP ${res.status})`);
  const data = (await res.json()) as { orders?: PayUOrder[] };
  return data.orders?.[0] ?? null;
}

/**
 * Receives ("odbierz") a payment waiting for the shop's receipt, as when automatic receipt
 * is switched off for the point of sale. Afterwards PayU reports it COMPLETED.
 */
export async function capturePayUOrder(cfg: PayUConfig, orderId: string): Promise<void> {
  const token = await accessToken(cfg);
  const res = await fetch(`${cfg.baseUrl}/api/v2_1/orders/${encodeURIComponent(orderId)}/status`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId, orderStatus: "COMPLETED" }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { status?: { statusCode?: string; statusDesc?: string } };
  if (data.status?.statusCode !== "SUCCESS") {
    throw new Error(`PayU: nie udało się odebrać płatności (HTTP ${res.status}, ${data.status?.statusCode ?? "brak statusu"} ${data.status?.statusDesc ?? ""})`.trim());
  }
}

/**
 * Checks the OpenPayU-Signature header of a notification:
 * "sender=checkout;signature=…;algorithm=MD5;content=DOCUMENT", signature = hash(body + second key).
 */
export function verifyPayUSignature(rawBody: string, header: string | null, md5Key: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(";").map((p) => {
    const i = p.indexOf("=");
    return [p.slice(0, i).trim().toLowerCase(), p.slice(i + 1).trim()];
  }));
  const algorithm = (parts.algorithm ?? "MD5").toUpperCase().replace("-", "");
  const hash = algorithm === "MD5" ? "md5" : algorithm === "SHA256" ? "sha256" : null;
  const given = parts.signature?.toLowerCase();
  if (!hash || !given || !/^[a-f0-9]+$/.test(given)) return false;
  const expected = createHash(hash).update(rawBody + md5Key).digest("hex");
  return expected.length === given.length && timingSafeEqual(Buffer.from(expected), Buffer.from(given));
}
