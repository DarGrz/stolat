import { NextRequest, NextResponse } from "next/server";
import { ADMIN_METHOD_HEADER, ADMIN_PATH_HEADER } from "@/lib/admin/request-headers";

/** Same as ADMIN_COOKIE_NAME in admin-auth (not imported: that module pulls the database and mail into the middleware). */
const ADMIN_COOKIE_NAME = "slc_admin_token";

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};

export function middleware(req: NextRequest): NextResponse {
  const { pathname } = req.nextUrl;

  if (
    pathname === "/admin/login" ||
    pathname === "/api/admin/login" ||
    pathname === "/api/admin/logout" ||
    // Authenticates with its own refresh cookie.
    pathname === "/api/admin/refresh" ||
    // Cron endpoint authenticates itself with CRON_SECRET (Bearer header).
    pathname === "/api/admin/cleanup" ||
    pathname === "/api/admin/audit-digest" ||
    pathname === "/api/admin/email-bounces"
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) {
    if (pathname.startsWith("/api/admin/")) {
      return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
    }
    const loginUrl = new URL("/admin/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  // For the admin log: the route sees which request this is (set here, so a client cannot fake it).
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set(ADMIN_METHOD_HEADER, req.method);
  requestHeaders.set(ADMIN_PATH_HEADER, pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}
