import { after, NextResponse } from "next/server";
import { getAuthenticatedAdminUser, setAdminSessionCookies } from "@/lib/admin-auth";
import { recordAdminEvent, requestInfo } from "@/lib/admin/audit";

export async function POST(req: Request) {
  const admin = await getAuthenticatedAdminUser().catch(() => null);
  if (admin) {
    const event = { kind: "logout" as const, action: "wylogowanie", adminEmail: admin.email ?? null, ...requestInfo(req.headers) };
    after(() => recordAdminEvent(event));
  }
  const res = NextResponse.json({ ok: true });
  setAdminSessionCookies(res, null);
  return res;
}
