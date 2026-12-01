import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";

/** Admin e-mail for audit fields, or a 401 response. */
export async function requireAdmin(): Promise<{ email: string } | NextResponse> {
  const admin = await getAuthenticatedAdminUser();
  if (!admin?.email) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  return { email: admin.email };
}

export function errorResponse(err: unknown, status = 500): NextResponse {
  const errors = (err as { errors?: string[] })?.errors;
  const message = err instanceof Error ? err.message : "Nieznany błąd.";
  return NextResponse.json({ error: message, ...(errors ? { errors } : {}) }, { status: errors ? 422 : status });
}
