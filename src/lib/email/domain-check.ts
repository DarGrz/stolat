import { resolve4, resolve6, resolveMx } from "node:dns/promises";

const TIMEOUT_MS = 3_000;
const cache = new Map<string, { ok: boolean; at: number }>();
const CACHE_MS = 60 * 60 * 1000;

/** DNS answered "no such domain" or "no such record" (not a failure of our resolver). */
function missing(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "ENOTFOUND" || code === "ENODATA" || code === "NXDOMAIN";
}

async function lookup(domain: string): Promise<boolean> {
  try {
    const mx = await resolveMx(domain);
    // A "null MX" (RFC 7505: exchange "." or empty) says the domain takes no mail.
    if (mx.length) return mx.some((r) => r.exchange && r.exchange !== ".");
  } catch (err) {
    if (!missing(err)) throw err;
  }
  // No MX: mail goes to the domain's own address (RFC 5321), if it has one.
  for (const resolve of [resolve4, resolve6]) {
    try {
      if ((await resolve(domain)).length) return true;
    } catch (err) {
      if (!missing(err)) throw err;
    }
  }
  return false;
}

/**
 * Whether the e-mail's domain can receive mail (has an MX record, or an address to fall back to).
 * Never blocks a customer because of our DNS: a timeout or resolver error counts as yes.
 */
export async function emailDomainAcceptsMail(email: string): Promise<boolean> {
  const domain = email.trim().toLowerCase().split("@").pop() ?? "";
  if (!domain) return false;
  const hit = cache.get(domain);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.ok;
  let ok: boolean;
  try {
    ok = await Promise.race([
      lookup(domain),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(true), TIMEOUT_MS)),
    ]);
  } catch {
    return true;
  }
  cache.set(domain, { ok, at: Date.now() });
  return ok;
}
