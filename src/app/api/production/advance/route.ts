import { NextResponse, after } from "next/server";
import { timingSafeEqual } from "crypto";
import { IN_PROCESS_DEADLINE_MS, internalSecret, kickProduction, kickStalledProductions, runProductionSteps } from "@/workflows/production/pipeline";

export const runtime = "nodejs";
// Scenes, rendering and YouTube upload can take a few minutes.
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const header = req.headers.get("authorization") || "";
  const expected = `Bearer ${internalSecret()}`;
  return header.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

/** Internal: runs as many production steps as fit in this invocation, then hands off. */
export async function POST(req: Request) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { orderId } = (await req.json().catch(() => ({}))) as { orderId?: string };
  if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return NextResponse.json({ error: "Invalid orderId" }, { status: 400 });
  }

  const startedAt = Date.now();
  after(async () => {
    const result = await runProductionSteps(orderId, startedAt + IN_PROCESS_DEADLINE_MS);
    if (result === "out_of_time") await kickProduction(orderId);
    // Nudge other orders that lost their hand-off between steps.
    await kickStalledProductions(orderId);
  });

  return NextResponse.json({ accepted: true }, { status: 202 });
}
