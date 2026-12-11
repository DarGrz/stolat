/**
 * Sales register for the accountant (CSV for Polish Excel: semicolons, decimal commas):
 * every paid customer order with its country evidence and the VAT recorded at payment,
 * then the manually entered sales of other services.
 */
import { STATUS_LABELS } from "./country";
import { SALE_KIND_LABELS, saleKind, type ManualSale } from "./vat";
import type { StatsOrder } from "./stats";

const zl = (grosze: number | null | undefined) => (typeof grosze === "number" ? (grosze / 100).toFixed(2).replace(".", ",") : "");
const cell = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Formula-looking values are quoted with a leading apostrophe (no spreadsheet injection).
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const warsaw = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Warsaw" }) : "";

/** Midnight in Warsaw of a "YYYY-MM-DD" day, as an ISO time (CET or CEST). */
export function warsawMidnight(day: string): string {
  const utc = new Date(`${day}T00:00:00Z`);
  const asWarsaw = new Date(utc.toLocaleString("en-US", { timeZone: "Europe/Warsaw" }));
  const asUtc = new Date(utc.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(utc.getTime() - (asWarsaw.getTime() - asUtc.getTime())).toISOString();
}

export const VAT_EXPORT_HEADER = [
  "id_zamowienia", "data_zamowienia", "data_platnosci", "rodzaj_sprzedazy", "kraj_klienta", "status_kraju",
  "kraj_ip", "kraj_kampanii", "kraj_karty", "kraj_adresu_rozliczeniowego", "kraj_rachunku", "operator", "metoda",
  "kraj_vat", "stawka_vat", "brutto", "netto", "vat", "waluta", "procedura", "vat_zapisany",
];

/** Paid orders whose payment falls in [from, to) (Polish time is in the dates shown). */
export function vatExportCsv(orders: StatsOrder[], manual: ManualSale[], from: string, to: string): string {
  const lines = [VAT_EXPORT_HEADER.join(";")];
  const paid = orders
    .filter((o) => o.paid)
    .map((o) => ({ o, paidAt: o.market?.paidAt ?? o.createdAt }))
    .filter(({ paidAt }) => paidAt >= from && paidAt < to)
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
  for (const { o, paidAt } of paid) {
    const m = o.market;
    const recorded = typeof m?.vatAmount === "number";
    lines.push([
      o.id, warsaw(o.createdAt), warsaw(paidAt), SALE_KIND_LABELS[saleKind(m?.customerCountry)], m?.customerCountry,
      m?.verificationStatus ? STATUS_LABELS[m.verificationStatus] : "nieustalony",
      m?.ipCountry, m?.campaignCountry, m?.cardCountry, m?.billingCountry, m?.paymentCountry, m?.paymentProvider, m?.paymentMethod,
      m?.vatCountry, recorded ? String(m?.vatRate).replace(".", ",") : "", zl(m?.grossAmount ?? o.amountGrosze),
      recorded ? zl(m?.netAmount) : "", recorded ? zl(m?.vatAmount) : "", "PLN", m?.taxScheme,
      recorded ? warsaw(m?.vatRecordedAt) : "nie (brak trybu VAT przy płatności)",
    ].map(cell).join(";"));
  }
  const years = new Set([Number(from.slice(0, 4)), Number(to.slice(0, 4))]);
  const extra = manual.filter((s) => years.has(s.year));
  if (extra.length) {
    lines.push("", ["sprzedaz_reczna_rok", "netto", "opis"].join(";"));
    for (const s of extra) lines.push([s.year, zl(s.netGrosze), s.note].map(cell).join(";"));
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
