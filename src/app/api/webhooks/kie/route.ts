import { NextResponse } from "next/server";
import { orderStore } from "@/lib/orders-store";
import { kickProduction } from "@/workflows/production/pipeline";

/**
 * Kie.ai (Suno) callback. The payload is not signed, so it is only used as a hint:
 * the pipeline re-checks the task status with the Kie API before using any result.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const taskId: string | undefined = body?.data?.task_id || body?.data?.taskId;
    const callbackType: string | undefined = body?.data?.callbackType;
    console.log("[Kie Webhook] callback:", JSON.stringify({ code: body?.code, taskId, callbackType }));

    if (taskId && typeof taskId === "string" && taskId.length < 200 && (callbackType === "complete" || callbackType === "error" || !callbackType)) {
      const orderId = await orderStore.findOrderIdByMusicTaskId(taskId);
      if (orderId) await kickProduction(orderId);
    }
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
