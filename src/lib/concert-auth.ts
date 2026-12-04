import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

/** The streamer authenticates with `Authorization: Bearer CONCERT_TOKEN`; null = allowed. */
export function concertUnauthorized(request: Request): NextResponse | null {
  const token = process.env.CONCERT_TOKEN;
  if (!token) return NextResponse.json({ error: "Koncert nie jest skonfigurowany." }, { status: 503 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${token}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
