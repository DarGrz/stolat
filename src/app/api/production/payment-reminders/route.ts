import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { internalSecret } from "@/workflows/production/pipeline";
import { expireUnpaidOrders, sendPaymentReminders } from "@/workflows/reconciliation/payment-reminders";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Internal: the runner (Railway, no SMTP) asks the site every few minutes to send payment reminders and switch off 48 h old unpaid orders. */
export async function POST(req: Request) {
  const header = req.headers.get("authorization") || "";
  const expected = `Bearer ${internalSecret()}`;
  if (header.length !== expected.length || !timingSafeEqual(Buffer.from(header), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await sendPaymentReminders();
    // Unpaid orders 48 h old are switched off (their song clip deleted).
    const expired = await expireUnpaidOrders().catch((error: unknown) => {
      console.error("[expire] failed:", error instanceof Error ? error.message : error);
      return 0;
    });
    return NextResponse.json({ ...result, expired });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Reminders failed";
    console.error("[reminder] batch failed:", message);
    return NextResponse.json({ error: message.slice(0, 300) }, { status: 502 });
  }
}
