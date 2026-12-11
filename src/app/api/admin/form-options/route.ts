import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { setFormOptions } from "@/lib/form-options";

export const runtime = "nodejs";

const body = z.object({ characters: z.boolean(), surprise: z.boolean() });

/** Admin: switches the order form's "Postacie" and "Niespodzianka" gift tiles on or off. */
export async function POST(request: Request) {
  if (!(await getAuthenticatedAdminUser())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Nieprawidłowe żądanie." }, { status: 400 });
  try {
    await setFormOptions(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Błąd zapisu" }, { status: 500 });
  }
}
