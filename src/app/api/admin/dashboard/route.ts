import { NextResponse } from "next/server";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { eligibleForFacebook, type SocialKind } from "@/lib/facebook-publication";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { visibleSocialPublications } from "@/services/facebook/instagram-service";
import type { OrderRecord } from "@/types/order";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type OrderRow = {
  id: string;
  token_hash: string;
  recipient_name: string;
  occasion_type: string;
  payment_status: OrderRecord["paymentStatus"];
  fulfillment_status: OrderRecord["fulfillmentStatus"];
  allow_public_distribution: boolean;
  facebook_consent_version: string | null;
  amount_grosze: number;
};

type ProductionRow = {
  order_id: string;
  state: OrderRecord["productionState"];
  last_error: string | null;
  parameters_json: Pick<OrderRecord, "lyricsResult" | "assets" | "youtubeResult" | "youtubeShortResult" | "costs" | "createdByAdmin" | "freeSong"> | null;
};

type FacebookRow = {
  order_id: string;
  kind: SocialKind;
  state: string;
  last_error: string | null;
};

export async function GET() {
  if (!(await getAuthenticatedAdminUser())) {
    return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  }
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "Brak konfiguracji bazy danych." }, { status: 503 });

  const { data: rows, error: ordersError } = await db.from("orders")
    .select("id,token_hash,recipient_name,occasion_type,payment_status,fulfillment_status,allow_public_distribution,facebook_consent_version,amount_grosze")
    .order("created_at", { ascending: false }).limit(100);
  if (ordersError || !rows) {
    console.error("[admin-dashboard] orders query failed:", ordersError?.message);
    return NextResponse.json({ error: "Nie udało się pobrać zamówień." }, { status: 503 });
  }
  const orders = rows as OrderRow[];
  if (!orders.length) {
    return NextResponse.json({ orders: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const ids = orders.map((order) => order.id);
  const [productionsResult, facebookResult] = await Promise.all([
    db.from("productions").select("order_id,state,last_error,parameters_json").in("order_id", ids),
    db.from("facebook_publications").select("order_id,kind,state,last_error").in("order_id", ids),
  ]);
  if (productionsResult.error || facebookResult.error || !productionsResult.data || !facebookResult.data) {
    console.error("[admin-dashboard] production or Facebook query failed:",
      productionsResult.error?.message, facebookResult.error?.message);
    return NextResponse.json({ error: "Nie udało się pobrać statusów produkcji." }, { status: 503 });
  }
  const productions = new Map((productionsResult.data as ProductionRow[]).map((row) => [row.order_id, row]));
  const facebook = visibleSocialPublications(facebookResult.data as FacebookRow[]);
  return NextResponse.json({
    orders: orders.map((row) => {
      const production = productions.get(row.id);
      const extra = production?.parameters_json;
      const eligibility = {
        paymentStatus: row.payment_status,
        createdByAdmin: extra?.createdByAdmin === true,
        allowPublicDistribution: row.allow_public_distribution,
        facebookConsentVersion: row.facebook_consent_version ?? undefined,
        productionState: production?.state,
        assets: extra?.assets,
        youtubeResult: extra?.youtubeResult,
        youtubeShortResult: extra?.youtubeShortResult,
        freeSong: extra?.freeSong,
      };
      return {
        id: row.id,
        actionToken: row.token_hash,
        recipientName: row.recipient_name,
        title: extra?.lyricsResult?.title ?? null,
        occasion: row.occasion_type,
        paymentStatus: row.payment_status,
        createdByAdmin: extra?.createdByAdmin === true,
        allowPublicDistribution: row.allow_public_distribution,
        productionState: production?.state ?? row.fulfillment_status,
        lastError: production?.last_error ?? null,
        amountGrosze: row.amount_grosze,
        totalCostUsd: extra?.costs?.totalUsd ?? null,
        costs: extra?.costs?.items.map(({ provider, usd }) => ({ provider, usd })) ?? [],
        youtubeUrl: extra?.youtubeResult?.url ?? null,
        youtubeShortError: extra?.youtubeShortResult?.status === "failed"
          ? extra.youtubeShortResult.error ?? "Nie udało się przesłać." : null,
        facebook: facebook.filter((item) => item.order_id === row.id).map((item) => ({
          kind: item.kind,
          state: item.state,
          lastError: item.last_error,
          canRetry: ["pending", "failed"].includes(item.state) && eligibleForFacebook(eligibility, item.kind),
        })),
      };
    }),
  }, { headers: { "Cache-Control": "no-store" } });
}
