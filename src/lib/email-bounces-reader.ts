/**
 * Reads the delivery reports (bounces) from our mailbox over IMAP: the shop sends through the
 * hosting's SMTP (LH.pl), so a failed e-mail comes back as a report to that mailbox. Only reads:
 * nothing is deleted or marked as read; processed reports are remembered by Message-ID
 * (site_settings "bounce_processed"). IMAP_HOST / IMAP_USER / IMAP_PASS, else the SMTP ones.
 */
import { ImapFlow } from "imapflow";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { handleBounce, parseBounce } from "@/lib/email-bounces";

const KEY = "bounce_processed";
const KEEP = 1000;
const DAYS = 3;

async function processedIds(): Promise<string[]> {
  const db = getSupabaseAdmin();
  if (!db) return [];
  const { data } = await db.from("site_settings").select("value").eq("key", KEY).maybeSingle();
  const ids = (data?.value as { ids?: unknown } | undefined)?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
}

async function saveProcessed(ids: string[]) {
  const db = getSupabaseAdmin();
  if (!db) return;
  await db.from("site_settings").upsert({ key: KEY, value: { ids: ids.slice(-KEEP) }, updated_at: new Date().toISOString() });
}

export async function checkBounces(): Promise<{ checked: number; bounces: number; orders: number; error?: string }> {
  const host = process.env.IMAP_HOST || process.env.SMTP_HOST;
  const user = process.env.IMAP_USER || process.env.SMTP_USER;
  const pass = process.env.IMAP_PASS || process.env.SMTP_PASS;
  if (!host || !user || !pass) return { checked: 0, bounces: 0, orders: 0, error: "Brak danych skrzynki (IMAP/SMTP)." };
  const client = new ImapFlow({ host, port: Number(process.env.IMAP_PORT || 993), secure: true, auth: { user, pass }, logger: false });
  const done = await processedIds();
  const seen = new Set(done);
  let checked = 0, bounces = 0, orders = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = await client.search({ since: new Date(Date.now() - DAYS * 864e5) }, { uid: true });
      if (uids && uids.length) {
        for await (const msg of client.fetch(uids.slice(-300), { uid: true, envelope: true, source: true }, { uid: true })) {
          const id = msg.envelope?.messageId || `uid-${msg.uid}`;
          if (seen.has(id)) continue;
          checked++;
          seen.add(id);
          done.push(id);
          const bounce = parseBounce(msg.envelope?.subject ?? "", msg.source?.toString("utf8").slice(0, 200_000) ?? "");
          if (!bounce) continue;
          bounces++;
          orders += await handleBounce(bounce).catch((e) => { console.error("[bounces]", e); return 0; });
        }
      }
    } finally {
      lock.release();
    }
    await client.logout();
  } catch (err) {
    await client.close();
    return { checked, bounces, orders, error: err instanceof Error ? err.message : String(err) };
  } finally {
    if (checked) await saveProcessed(done).catch((e) => console.error("[bounces] save", e));
  }
  return { checked, bounces, orders };
}
