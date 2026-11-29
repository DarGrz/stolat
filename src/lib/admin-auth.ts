import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";

export const ADMIN_COOKIE_NAME = "slc_admin_token";

export function isAllowedAdminEmail(email?: string | null): boolean {
  const allowList = process.env.ADMIN_EMAILS;
  if (!allowList || !allowList.trim()) {
    // Fail closed: without an explicit allow-list nobody is an admin.
    console.error("[admin-auth] ADMIN_EMAILS is not set — admin access denied.");
    return false;
  }
  if (!email) return false;
  const allowed = allowList
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.toLowerCase());
}

export function getSupabasePublicClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthenticatedAdminUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;

  const supabase = getSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;

  if (!isAllowedAdminEmail(data.user.email)) {
    return null;
  }

  return data.user;
}
