import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { browserLabel, classifyAdminRequest } from "@/lib/admin/audit";
import { readAdminClaims, sessionTooOld } from "@/lib/admin/sessions";

function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? routes(p) : f === "route.ts" ? [p] : [];
  });
}

describe("admin routes", () => {
  it("every admin API route checks the admin session (or is a login/cron route)", () => {
    const open = new Set(["login", "logout", "refresh", "cleanup", "audit-digest", "email-bounces"]);
    const unchecked = routes("src/app/api/admin").filter((file) => {
      const name = path.relative("src/app/api/admin", path.dirname(file));
      if (open.has(name)) return false;
      return !/getAuthenticatedAdminUser|requireAdmin/.test(readFileSync(file, "utf8"));
    });
    expect(unchecked).toEqual([]);
  });
  it("cron routes check the secret", () => {
    for (const name of ["cleanup", "audit-digest", "email-bounces"]) expect(readFileSync(`src/app/api/admin/${name}/route.ts`, "utf8")).toMatch(/CRON_SECRET/);
  });
});

describe("admin log", () => {
  it("logs changes and downloads, not viewing", () => {
    expect(classifyAdminRequest("GET", "/api/admin/dashboard")).toBeNull();
    expect(classifyAdminRequest("GET", "/api/admin/vat-export")).toMatchObject({ kind: "download", urgent: true });
    expect(classifyAdminRequest("GET", "/api/admin/orders/abc123/song")).toMatchObject({ kind: "download", target: "abc123", urgent: false });
    expect(classifyAdminRequest("POST", "/api/admin/orders/abc123/action")).toBeNull();
    expect(classifyAdminRequest("POST", "/api/admin/orders")).toMatchObject({ kind: "change", action: "POST orders" });
    expect(classifyAdminRequest("POST", "/api/admin/ai-config/7/activate")).toMatchObject({ kind: "change", urgent: true, target: "7" });
    expect(classifyAdminRequest("POST", "/api/admin/login")).toBeNull();
  });
  it("names the browser", () => {
    expect(browserLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe("Chrome na macOS");
    expect(browserLabel(null)).toBe("nieznana przeglądarka");
  });
});

describe("admin session", () => {
  const token = (payload: object) => `x.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.y`;
  it("reads the session id and the login time", () => {
    expect(readAdminClaims(token({ session_id: "s1", amr: [{ method: "password", timestamp: 1000 }] }))).toEqual({ sessionId: "s1", authTime: 1000 });
    expect(readAdminClaims("bad")).toEqual({ sessionId: null, authTime: null });
  });
  it("ends 12 hours after the login", () => {
    const login = 1_800_000_000;
    expect(sessionTooOld({ sessionId: "s", authTime: login }, (login + 11 * 3600) * 1000)).toBe(false);
    expect(sessionTooOld({ sessionId: "s", authTime: login }, (login + 13 * 3600) * 1000)).toBe(true);
    expect(sessionTooOld({ sessionId: "s", authTime: null })).toBe(false);
  });
});
