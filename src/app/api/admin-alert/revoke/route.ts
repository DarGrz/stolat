import { after, NextRequest, NextResponse } from "next/server";
import { recordAdminEvent, requestInfo, verifyRevokeLink } from "@/lib/admin/audit";
import { revokeSession } from "@/lib/admin/sessions";

/**
 * "To nie ja" from the login e-mail. The link opens a page with a button (GET changes nothing:
 * mail scanners open links on their own); the button ends that admin session. Signed link,
 * no login needed. The password still has to be changed.
 */
const page = (body: string) => new NextResponse(
  `<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Panel StoLatCi.pl</title></head><body style="font-family:Arial,sans-serif;max-width:520px;margin:60px auto;padding:0 20px;color:#38282a">${body}</body></html>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
);

export async function GET(req: NextRequest) {
  const s = req.nextUrl.searchParams.get("s");
  const sig = req.nextUrl.searchParams.get("sig");
  if (!verifyRevokeLink(s, sig)) return page("<p>Ten link jest nieprawidłowy.</p>");
  return page(`<h2>Zakończyć tę sesję panelu?</h2><p>Osoba zalogowana w tej sesji zostanie od razu wylogowana. Potem zmień hasło do panelu.</p>
<form method="post"><input type="hidden" name="s" value="${s!.replace(/[^\w-]/g, "")}"><input type="hidden" name="sig" value="${sig!.replace(/[^\w-]/g, "")}"><button style="background:#66102a;color:#fff;border:0;padding:12px 20px;font-size:16px;border-radius:8px;cursor:pointer">To nie ja – zakończ sesję</button></form>`);
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const s = form?.get("s")?.toString() ?? null;
  const sig = form?.get("sig")?.toString() ?? null;
  if (!verifyRevokeLink(s, sig)) return page("<p>Ten link jest nieprawidłowy.</p>");
  try {
    await revokeSession(s!);
  } catch (err) {
    console.error("[admin-alert] revoke", err);
    return page("<p>Nie udało się zakończyć sesji. Spróbuj jeszcze raz albo od razu zmień hasło.</p>");
  }
  const event = { kind: "security" as const, action: "sesja zakończona z e-maila („To nie ja”)", target: s, ...requestInfo(req.headers) };
  after(() => recordAdminEvent(event));
  return page("<h2>Sesja zakończona</h2><p>Ta sesja panelu została wylogowana. Teraz zmień hasło do panelu (Supabase → Authentication).</p>");
}
