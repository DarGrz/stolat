import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { kickProduction } from "@/workflows/production/pipeline";

/**
 * MusicAPI.ai callback (the backup music provider). Used only as a hint: the pipeline asks
 * MusicAPI for the task itself before using any result, so the payload is never trusted.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { task_id?: unknown; data?: { task_id?: unknown } | unknown[] };
    const nested = body?.data && !Array.isArray(body.data) ? (body.data as { task_id?: unknown }).task_id : undefined;
    const taskId = typeof body?.task_id === "string" ? body.task_id : typeof nested === "string" ? nested : undefined;
    console.log("[MusicAPI Webhook] callback:", JSON.stringify({ taskId }));
    if (taskId && taskId.length < 200) {
      const orderId = await orderStore.findOrderIdByMusicTaskId(taskId);
      if (orderId) await kickProduction(orderId);
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
