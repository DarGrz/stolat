/**
 * Simple in-memory fixed-window rate limiter keyed by client IP.
 *
 * On serverless each instance keeps its own counters, so this is a
 * best-effort brake against bursts/spam, not a hard global limit.
 * For a strict limit move the counters to a shared store (e.g. Upstash Redis).
 */
type Bucket = { count: number; resetAt: number };

const globalForLimiter = globalThis as unknown as {
  __stolatciRateLimit?: Map<string, Bucket>;
};
const buckets = globalForLimiter.__stolatciRateLimit ?? new Map<string, Bucket>();
globalForLimiter.__stolatciRateLimit = buckets;

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): { ok: boolean; retryAfterSeconds: number } {
  const now = Date.now();

  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }

  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSeconds: 0 };
  }

  bucket.count += 1;
  if (bucket.count > limit) {
    return { ok: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfterSeconds: 0 };
}
