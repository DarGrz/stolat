import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedAdminUser } from "@/lib/admin-auth";
import { normalizeCountry } from "@/lib/market/country";
import { getMarketSettings, saveMarketSettings } from "@/lib/market/store";
import { VAT_MODES, type VatMode } from "@/lib/market/vat";

export const runtime = "nodejs";

const grosze = z.number().finite().min(0).max(100_000_000).transform((zl) => Math.round(zl * 100));
const schema = z.discriminatedUnion("action", [
  // The mode changes only on an explicit choice, confirmed by typing the mode's word in the panel.
  z.object({ action: z.literal("vat_mode"), mode: z.enum(VAT_MODES as [VatMode, ...VatMode[]]), confirm: z.string() }),
  z.object({ action: z.literal("vat_rate"), country: z.string(), rate: z.number().min(0).max(50).nullable() }),
  z.object({ action: z.literal("oss_statuses"), statuses: z.array(z.enum(["potwierdzony", "jedno_zrodlo", "do_weryfikacji"])) }),
  z.object({ action: z.literal("manual_sale_add"), year: z.number().int().min(2020).max(2100), netZl: grosze, note: z.string().max(200) }),
  z.object({ action: z.literal("manual_sale_remove"), id: z.string() }),
  z.object({ action: z.literal("ad_cost_add"), month: z.string().regex(/^\d{4}-\d{2}$/), market: z.enum(["PL", "DE", "EU", "NON_EU", "UNKNOWN"]), grossZl: grosze, note: z.string().max(200) }),
  z.object({ action: z.literal("ad_cost_remove"), id: z.string() }),
  z.object({ action: z.literal("usd_pln"), rate: z.number().min(1).max(10) }),
]);

/** Market and VAT settings from the "Rynki i VAT" admin page. */
export async function POST(request: Request) {
  const admin = await getAuthenticatedAdminUser();
  if (!admin) return NextResponse.json({ error: "Brak autoryzacji." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Nieprawidłowe dane." }, { status: 400 });
  const input = parsed.data;
  const s = await getMarketSettings();
  switch (input.action) {
    case "vat_mode":
      if (input.confirm.trim().toUpperCase() !== input.mode.toUpperCase()) {
        return NextResponse.json({ error: `Aby zmienić tryb, wpisz ${input.mode.toUpperCase()}.` }, { status: 400 });
      }
      s.vatMode = input.mode;
      s.vatModeChangedAt = new Date().toISOString();
      s.vatModeChangedBy = admin.email ?? admin.id;
      break;
    case "vat_rate": {
      const code = normalizeCountry(input.country);
      if (!code) return NextResponse.json({ error: "Kod kraju: dwie litery, np. DE." }, { status: 400 });
      if (input.rate === null) {
        if (code === "PL") return NextResponse.json({ error: "Stawka PL jest wymagana." }, { status: 400 });
        delete s.vatRates[code];
      } else s.vatRates[code] = input.rate;
      break;
    }
    case "oss_statuses":
      s.ossStatuses = input.statuses;
      break;
    case "manual_sale_add":
      s.manualSales.push({ id: randomUUID(), year: input.year, netGrosze: input.netZl, note: input.note.trim() });
      break;
    case "manual_sale_remove":
      s.manualSales = s.manualSales.filter((m) => m.id !== input.id);
      break;
    case "ad_cost_add":
      s.adCosts.push({ id: randomUUID(), month: input.month, market: input.market, grossGrosze: input.grossZl, note: input.note.trim() });
      break;
    case "ad_cost_remove":
      s.adCosts = s.adCosts.filter((c) => c.id !== input.id);
      break;
    case "usd_pln":
      s.usdPln = input.rate;
      break;
  }
  try {
    await saveMarketSettings(s);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Nie udało się zapisać." }, { status: 503 });
  }
  return NextResponse.json({ settings: s });
}
