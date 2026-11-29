import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    console.log("[Kie Webhook] Received callback:", JSON.stringify({
      code: body?.code,
      taskId: body?.data?.task_id || body?.data?.taskId,
      callbackType: body?.data?.callbackType,
    }));
    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
}
