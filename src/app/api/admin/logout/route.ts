import { NextResponse } from "next/server";
import { setAdminSessionCookies } from "@/lib/admin-auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  setAdminSessionCookies(res, null);
  return res;
}
