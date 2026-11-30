import { timingSafeEqual } from "crypto";
import { after, NextResponse } from "next/server";
import { internalSecret } from "@/workflows/production/pipeline";
import { publishFacebookOrder } from "@/workflows/production/facebook";
import { SOCIAL_KINDS, type SocialKind } from "@/lib/facebook-publication";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: Request) {
  const header = req.headers.get("authorization") || "";
  const expected = `Bearer ${internalSecret()}`;
  if (header.length !== expected.length || !timingSafeEqual(Buffer.from(header), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !("orderId" in body) || !("kind" in body)
    || typeof body.orderId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.orderId)
    || !SOCIAL_KINDS.includes(body.kind as SocialKind)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { orderId } = body;
  const kind = body.kind as SocialKind;
  after(async () => {
    try {
      await publishFacebookOrder(orderId, kind);
    } catch (error) {
      console.error("[facebook] publication worker failed:", orderId, kind, error);
    }
  });
  return NextResponse.json({ accepted: true }, { status: 202 });
}
