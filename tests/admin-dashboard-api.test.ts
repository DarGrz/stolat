import { beforeEach, describe, expect, it, vi } from "vitest";
import { FACEBOOK_CONSENT_VERSION } from "@/lib/config";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/admin-auth", () => ({ getAuthenticatedAdminUser: mocks.auth }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseAdmin: () => ({ from: mocks.from }) }));

import { GET } from "@/app/api/admin/dashboard/route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ id: "admin" });
});

function mockQuery(results: Record<string, { data: unknown; error: unknown }>) {
  mocks.from.mockImplementation((table: string) => {
    const result = results[table];
    return {
      select() { return this; },
      order() { return this; },
      async limit() { return result; },
      async in() { return result; },
    };
  });
}

describe("native admin dashboard API", () => {
  it("denies unauthenticated access before reading data", async () => {
    mocks.auth.mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(mocks.from).not.toHaveBeenCalled();
  });

  it("returns only dashboard data and applies existing Facebook eligibility", async () => {
    mockQuery({
      orders: { data: [{
        id: "id", token_hash: "a".repeat(64), recipient_name: "Anna", occasion_type: "urodziny",
        payment_status: "paid", fulfillment_status: "completed", allow_public_distribution: true,
        facebook_consent_version: FACEBOOK_CONSENT_VERSION, amount_grosze: 2900,
      }], error: null },
      productions: { data: [{
        order_id: "id", state: "completed", last_error: null,
        parameters_json: {
          lyricsResult: { title: "Tytuł", lyrics: "private lyrics" },
          accessTokenEnc: "private-encrypted-token",
          assets: { video16x9: "private/path", short9x16: "private/short" },
          youtubeResult: { status: "uploaded", videoId: "youtube-id", url: "https://youtube.com/watch?v=id" },
          youtubeShortResult: { status: "failed" },
          costs: { totalUsd: 1.1, items: [{ provider: "kie", usd: 1.1 }] },
        },
      }], error: null },
      facebook_publications: { data: [
        { order_id: "id", kind: "video", state: "pending", last_error: null },
        { order_id: "id", kind: "reel", state: "pending", last_error: null },
      ], error: null },
    });
    const response = await GET();
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(body.orders[0].facebook).toEqual([
      { kind: "video", state: "pending", lastError: null, canRetry: true },
      { kind: "reel", state: "pending", lastError: null, canRetry: false },
    ]);
    expect(JSON.stringify(body)).not.toContain("private");
  });

  it("reports database failures instead of returning an empty dashboard", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockQuery({ orders: { data: null, error: { message: "unavailable" } } });
    const response = await GET();
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("Nie udało się pobrać zamówień.");
    vi.restoreAllMocks();
  });
});
