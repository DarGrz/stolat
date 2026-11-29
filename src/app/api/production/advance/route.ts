import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "crypto";
import { advanceProduction, internalSecret, kickProduction } from "@/workflows/production/pipeline";

export const runtime = "nodejs";
// Scenes, rendering and YouTube upload can take a few minutes.
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const header = req.headers.get("authorization") || "";
  const expected = `Bearer ${internalSecret()}`;
  return header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/** Internal: runs one production step in this invocation, then chains the next one. */
export async function POST(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { orderId } = (await req.json().catch(() => ({}))) as { orderId?: string };
  if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return NextResponse.json({ error: "Invalid orderId" }, { status: 400 });
  }

  after(async () => {
    const progressed = await advanceProduction(orderId);
    if (progressed) await kickProduction(orderId);
  });

  return NextResponse.json({ accepted: true }, { status: 202 });
}
