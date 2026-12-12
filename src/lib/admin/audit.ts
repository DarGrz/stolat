/**
 * The admin panel's log (table admin_audit, migration 0021): logins, failed logins, changes and
 * downloads, with who, when, IP, country and browser. Important events are e-mailed at once to
 * ADMIN_EMAILS (every login, repeated failed logins, data exports, AI config activation, market
 * settings); the rest goes into one daily summary. Writing never stops the admin's request.
 */
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { normalizeCountry } from "@/lib/market/country";
import { signForLink, verifyLinkSignature } from "@/lib/security/crypto";
import { sendAdminNoticeEmail } from "@/services/email/email-service";

export type AdminEventKind = "login" | "login_failed" | "logout" | "change" | "download" | "security";

export interface AdminEvent {
  kind: AdminEventKind;
  action: string;
  adminEmail?: string | null;
  target?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  country?: string | null;
  userAgent?: string | null;
  createdAt?: string;
}

export const KIND_LABELS: Record<AdminEventKind, string> = {
  login: "Logowanie",
  login_failed: "Nieudane logowanie",
  logout: "Wylogowanie",
  change: "Zmiana",
  download: "Pobranie",
  security: "Bezpieczeństwo",
};

/** Failed logins from one IP in 15 minutes before the login is refused (all servers together). */
export const LOGIN_FAILS_LIMIT = 5;
export const LOGIN_FAILS_WINDOW_MIN = 15;
/** From this many failed logins from one IP an e-mail goes out (once, at this count). */
export const LOGIN_FAILS_ALERT = 3;

/** IP, country (Vercel) and browser of a request. */
export function requestInfo(headers: Headers): { ip: string | null; country: string | null; userAgent: string | null } {
  const ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip")?.trim() || null;
  return {
    ip: ip?.slice(0, 64) ?? null,
    country: normalizeCountry(headers.get("x-vercel-ip-country")),
    userAgent: headers.get("user-agent")?.slice(0, 300) ?? null,
  };
}

/** Admin requests that are logged: every change (not GET) and the downloads; plain viewing is not. */
const DOWNLOADS: Array<[RegExp, string]> = [
  [/^\/api\/admin\/vat-export$/, "eksport VAT"],
  [/^\/api\/admin\/google-conversions$/, "eksport konwersji Google"],
  [/^\/api\/admin\/orders\/[^/]+\/song$/, "pobranie piosenki"],
  [/^\/api\/admin\/orders\/[^/]+\/photo$/, "pobranie zdjęcia klienta"],
  [/^\/api\/admin\/orders\/[^/]+\/page-link$/, "link do strony zamówienia"],
];
/** Logged by their own routes (the typed e-mail, the order action's name) or by the cron. */
const SELF_LOGGED = /^\/api\/admin\/(login|logout|refresh|cleanup|audit-digest|email-bounces|orders\/[^/]+\/action)$/;
/** Sent at once, not only in the daily summary. */
const URGENT = [/^\/api\/admin\/vat-export$/, /^\/api\/admin\/google-conversions$/, /^\/api\/admin\/ai-config\/[^/]+\/activate$/, /^\/api\/admin\/market$/];

export function classifyAdminRequest(method: string, path: string): { kind: "change" | "download"; action: string; target: string | null; urgent: boolean } | null {
  if (!path.startsWith("/api/admin/") || SELF_LOGGED.test(path)) return null;
  const target = path.match(/^\/api\/admin\/(?:orders|ai-config)\/([^/]+)/)?.[1] ?? null;
  const urgent = URGENT.some((re) => re.test(path));
  const download = DOWNLOADS.find(([re]) => re.test(path));
  if (method === "GET" || method === "HEAD") {
    return download ? { kind: "download", action: download[1], target, urgent } : null;
  }
  return { kind: "change", action: `${method} ${path.replace(/^\/api\/admin\//, "")}`, target, urgent };
}

export async function recordAdminEvent(event: AdminEvent): Promise<void> {
  const db = getSupabaseAdmin();
  if (!db) return;
  const { error } = await db.from("admin_audit").insert({
    kind: event.kind,
    action: event.action.slice(0, 300),
    admin_email: event.adminEmail?.slice(0, 200) ?? null,
    target: event.target?.slice(0, 200) ?? null,
    details: event.details ?? null,
    ip: event.ip ?? null,
    country: event.country ?? null,
    user_agent: event.userAgent ?? null,
  });
  if (error) console.error("[admin-audit] insert", error.message);
}

/** Failed logins from this IP in the last minutes; null when the log cannot be read. */
export async function failedLoginsSince(ip: string | null, minutes: number): Promise<number | null> {
  const db = getSupabaseAdmin();
  if (!db || !ip) return null;
  const since = new Date(Date.now() - minutes * 60_000).toISOString();
  const { count, error } = await db.from("admin_audit").select("id", { count: "exact", head: true })
    .eq("kind", "login_failed").eq("ip", ip).gte("created_at", since);
  return error ? null : count ?? 0;
}

export async function listAdminEvents(sinceIso: string, limit = 500): Promise<{ events: AdminEvent[]; error?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { events: [], error: "Brak bazy danych." };
  const { data, error } = await db.from("admin_audit").select("*").gte("created_at", sinceIso).order("created_at", { ascending: false }).limit(limit);
  if (error) return { events: [], error: error.message };
  return {
    events: (data ?? []).map((r) => ({
      kind: r.kind, action: r.action, adminEmail: r.admin_email, target: r.target, details: r.details,
      ip: r.ip, country: r.country, userAgent: r.user_agent, createdAt: r.created_at,
    })),
  };
}

const warsaw = (d = new Date()) => d.toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", dateStyle: "short", timeStyle: "medium" });

/** "Chrome na macOS" from a user agent, roughly; the full string stays in the log. */
export function browserLabel(ua: string | null | undefined): string {
  if (!ua) return "nieznana przeglądarka";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox"
    : /CriOS|Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "przeglądarka";
  const system = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS"
    : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "nieznany system";
  return `${browser} na ${system}`;
}

function whereLines(e: Pick<AdminEvent, "ip" | "country" | "userAgent">): string[] {
  return [`IP: ${e.ip ?? "nieznane"}${e.country ? ` (${e.country})` : ""}`, `Urządzenie: ${browserLabel(e.userAgent)}`];
}

/** Signed link that ends one admin session ("To nie ja"). */
export function revokeLink(sessionId: string): string {
  return `/api/admin-alert/revoke?s=${encodeURIComponent(sessionId)}&sig=${signForLink("admin-revoke", sessionId)}`;
}

export function verifyRevokeLink(sessionId: string | null, sig: string | null): boolean {
  return Boolean(sessionId) && verifyLinkSignature("admin-revoke", sessionId!, sig);
}

export async function notifyLogin(e: AdminEvent & { sessionId?: string | null }): Promise<void> {
  const r = await sendAdminNoticeEmail({
    subject: `Logowanie do panelu StoLatCi.pl: ${e.adminEmail ?? ""}`,
    lines: [
      `Ktoś zalogował się do panelu administratora.`,
      `Konto: ${e.adminEmail ?? "?"}`,
      `Kiedy: ${warsaw()}`,
      ...whereLines(e),
      e.sessionId ? "Jeśli to nie Ty: kliknij poniżej, aby zakończyć tę sesję, i od razu zmień hasło." : "Jeśli to nie Ty, od razu zmień hasło.",
    ],
    link: e.sessionId ? revokeLink(e.sessionId) : undefined,
    linkLabel: "To nie ja – zakończ tę sesję",
  });
  if (!r.sent) console.error("[admin-audit] login e-mail", r.error);
}

export async function notifyFailedLogins(e: AdminEvent, count: number): Promise<void> {
  const r = await sendAdminNoticeEmail({
    subject: `Nieudane logowania do panelu StoLatCi.pl (${count})`,
    lines: [
      `${count} nieudane próby logowania do panelu w ciągu ${LOGIN_FAILS_WINDOW_MIN} minut z jednego adresu.`,
      `Ostatni wpisany e-mail: ${e.adminEmail ?? "?"}`,
      `Kiedy: ${warsaw()}`,
      ...whereLines(e),
      `Po ${LOGIN_FAILS_LIMIT} próbach ten adres jest blokowany na ${LOGIN_FAILS_WINDOW_MIN} minut.`,
    ],
  });
  if (!r.sent) console.error("[admin-audit] failed-login e-mail", r.error);
}

export async function notifyUrgent(e: AdminEvent): Promise<void> {
  const r = await sendAdminNoticeEmail({
    subject: `Panel StoLatCi.pl: ${KIND_LABELS[e.kind].toLowerCase()} – ${e.action}`,
    lines: [
      `${KIND_LABELS[e.kind]}: ${e.action}${e.target ? ` (${e.target})` : ""}`,
      `Kto: ${e.adminEmail ?? "?"}`,
      `Kiedy: ${warsaw()}`,
      ...whereLines(e),
    ],
    link: "/admin/dziennik",
  });
  if (!r.sent) console.error("[admin-audit] urgent e-mail", r.error);
}

/** The daily summary of the last 24 h; nothing is sent when nothing happened. */
export async function sendDailyDigest(now = new Date()): Promise<{ sent: boolean; events: number; error?: string }> {
  const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const { events, error } = await listAdminEvents(since, 2000);
  if (error) return { sent: false, events: 0, error };
  if (!events.length) return { sent: false, events: 0 };
  const counts = new Map<string, number>();
  for (const e of events) counts.set(`${KIND_LABELS[e.kind]}: ${e.action}`, (counts.get(`${KIND_LABELS[e.kind]}: ${e.action}`) ?? 0) + 1);
  const people = [...new Set(events.map((e) => e.adminEmail).filter(Boolean))];
  const places = [...new Set(events.map((e) => `${e.ip ?? "?"}${e.country ? ` (${e.country})` : ""}`))];
  const r = await sendAdminNoticeEmail({
    subject: `Panel StoLatCi.pl – podsumowanie dnia (${events.length} zdarzeń)`,
    lines: [
      `Ostatnie 24 godziny w panelu administratora:`,
      ...[...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `${n} × ${k}`),
      `Kto: ${people.join(", ") || "?"}`,
      `Skąd: ${places.slice(0, 10).join(", ")}`,
    ],
    link: "/admin/dziennik",
  });
  return { sent: r.sent, events: events.length, error: r.error };
}
