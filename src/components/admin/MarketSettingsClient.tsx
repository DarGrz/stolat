"use client";

import { useState } from "react";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import { MARKET_LABELS } from "@/lib/market/country";
import { VAT_MODE_LABELS, VAT_MODES, type MarketSettings, type VatMode } from "@/lib/market/vat";

const zl = (grosze: number) => `${(grosze / 100).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
const AD_MARKETS = ["PL", "DE", "EU", "NON_EU", "UNKNOWN"] as const;
const STATUSES = [
  ["potwierdzony", "potwierdzony (2 zgodne źródła)"],
  ["jedno_zrodlo", "jedno źródło (np. tylko IP)"],
  ["do_weryfikacji", "do weryfikacji (sprzeczne dane)"],
] as const;

/** VAT mode, rates, manual sales and ad costs of the "Rynki i VAT" page. */
export function MarketSettingsClient({ initial }: { initial: MarketSettings }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [rate, setRate] = useState({ country: "", rate: "" });
  const [sale, setSale] = useState({ year: String(new Date().getFullYear()), net: "", note: "" });
  const [ad, setAd] = useState({ month: new Date().toISOString().slice(0, 7), market: "DE", gross: "", note: "" });

  async function send(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/market", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (redirectIfSessionExpired(res)) return false;
      const data = (await res.json()) as { settings?: MarketSettings; error?: string };
      if (!res.ok || !data.settings) {
        setMessage(data.error ?? "Nie udało się zapisać.");
        return false;
      }
      setS(data.settings);
      setMessage(done ?? "Zapisano.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Błąd sieci");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function changeMode(mode: VatMode) {
    if (mode === s.vatMode) return;
    const typed = window.prompt(`Zmiana trybu VAT na: „${VAT_MODE_LABELS[mode]}”.\n\nZmieniaj tylko po decyzji księgowości. Obowiązuje dla płatności od teraz; VAT zapisany wcześniej się nie zmienia.\n\nWpisz ${mode.toUpperCase()}, aby potwierdzić.`);
    if (typed === null) return;
    void send({ action: "vat_mode", mode, confirm: typed }, "Tryb VAT zmieniony.");
  }

  return (
    <div className="space-y-6 text-sm">
      {message && <p role="status" className="admin-notice rounded-xl px-4 py-2.5 font-semibold">{message}</p>}

      <div className="space-y-2">
        <h3 className="font-bold">Tryb VAT</h3>
        <div className="flex flex-col gap-1.5">
          {VAT_MODES.map((mode) => (
            <label key={mode} className="flex items-center gap-2">
              <input type="radio" name="vat-mode" checked={s.vatMode === mode} disabled={busy} onChange={() => changeMode(mode)} />
              <span className={s.vatMode === mode ? "font-semibold" : ""}>{VAT_MODE_LABELS[mode]}</span>
            </label>
          ))}
        </div>
        {s.vatModeChangedAt && (
          <p className="admin-muted text-xs">Ostatnia zmiana: {new Date(s.vatModeChangedAt).toLocaleString("pl-PL")} · {s.vatModeChangedBy}</p>
        )}
      </div>

      <div className="space-y-2">
        <h3 className="font-bold">Stawki VAT (%)</h3>
        <p className="admin-muted text-xs">Stawki podstawowe; sprawdź je z księgowością przed włączeniem trybu OSS. Kraj bez stawki dostaje stawkę polską z adnotacją w eksporcie.</p>
        <ul className="flex flex-wrap gap-2">
          {Object.entries(s.vatRates).sort().map(([code, value]) => (
            <li key={code} className="admin-card flex items-center gap-2 rounded-lg px-2.5 py-1">
              <span className="font-semibold">{code}</span> {String(value).replace(".", ",")}%
              {code !== "PL" && (
                <button type="button" disabled={busy} className="admin-muted text-xs underline" onClick={() => send({ action: "vat_rate", country: code, rate: null })}>usuń</button>
              )}
            </li>
          ))}
        </ul>
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          void send({ action: "vat_rate", country: rate.country, rate: Number(rate.rate.replace(",", ".")) }).then((ok) => ok && setRate({ country: "", rate: "" }));
        }}>
          <input className="admin-field w-20 px-2 py-1" placeholder="DE" maxLength={2} value={rate.country} onChange={(e) => setRate({ ...rate, country: e.target.value })} />
          <input className="admin-field w-24 px-2 py-1" placeholder="19" inputMode="decimal" value={rate.rate} onChange={(e) => setRate({ ...rate, rate: e.target.value })} />
          <button className="admin-secondary px-3 py-1" disabled={busy || !rate.country || !rate.rate}>Zapisz stawkę</button>
        </form>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold">Kiedy stosować stawkę kraju konsumenta (tryb OSS)</h3>
        <div className="flex flex-wrap gap-4">
          {STATUSES.map(([status, label]) => (
            <label key={status} className="flex items-center gap-2">
              <input type="checkbox" disabled={busy} checked={s.ossStatuses.includes(status)} onChange={(e) => send({
                action: "oss_statuses",
                statuses: e.target.checked ? [...s.ossStatuses, status] : s.ossStatuses.filter((x) => x !== status),
              })} />
              {label}
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold">Inna sprzedaż transgraniczna do konsumentów w UE (netto)</h3>
        <p className="admin-muted text-xs">Usługi spoza StoLatCi.pl, które liczą się do wspólnego progu 42 000 zł netto.</p>
        {s.manualSales.length > 0 && (
          <ul className="space-y-1">
            {s.manualSales.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">{m.year}</span><span>{zl(m.netGrosze)}</span><span className="admin-muted">{m.note}</span>
                <button type="button" disabled={busy} className="admin-muted text-xs underline" onClick={() => window.confirm("Usunąć ten wpis?") && send({ action: "manual_sale_remove", id: m.id })}>usuń</button>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          void send({ action: "manual_sale_add", year: Number(sale.year), netZl: Number(sale.net.replace(",", ".")), note: sale.note })
            .then((ok) => ok && setSale({ ...sale, net: "", note: "" }));
        }}>
          <input className="admin-field w-20 px-2 py-1" value={sale.year} inputMode="numeric" onChange={(e) => setSale({ ...sale, year: e.target.value })} aria-label="Rok" />
          <input className="admin-field w-32 px-2 py-1" placeholder="netto zł" inputMode="decimal" value={sale.net} onChange={(e) => setSale({ ...sale, net: e.target.value })} />
          <input className="admin-field w-64 px-2 py-1" placeholder="opis (np. Wizaro, faktura 12/2026)" value={sale.note} onChange={(e) => setSale({ ...sale, note: e.target.value })} />
          <button className="admin-secondary px-3 py-1" disabled={busy || !sale.net}>Dodaj</button>
        </form>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold">Koszty reklam (do rentowności)</h3>
        <p className="admin-muted text-xs">Kwota z faktury Meta za miesiąc, przypisana do rynku kampanii. Bez kosztów reklam rentowność się nie liczy.</p>
        {s.adCosts.length > 0 && (
          <ul className="space-y-1">
            {[...s.adCosts].sort((a, b) => b.month.localeCompare(a.month)).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">{c.month}</span><span>{MARKET_LABELS[c.market]}</span><span>{zl(c.grossGrosze)}</span><span className="admin-muted">{c.note}</span>
                <button type="button" disabled={busy} className="admin-muted text-xs underline" onClick={() => window.confirm("Usunąć ten koszt?") && send({ action: "ad_cost_remove", id: c.id })}>usuń</button>
              </li>
            ))}
          </ul>
        )}
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          void send({ action: "ad_cost_add", month: ad.month, market: ad.market, grossZl: Number(ad.gross.replace(",", ".")), note: ad.note })
            .then((ok) => ok && setAd({ ...ad, gross: "", note: "" }));
        }}>
          <input type="month" className="admin-field px-2 py-1" value={ad.month} onChange={(e) => setAd({ ...ad, month: e.target.value })} />
          <select className="admin-field px-2 py-1" value={ad.market} onChange={(e) => setAd({ ...ad, market: e.target.value })}>
            {AD_MARKETS.map((m) => <option key={m} value={m}>{MARKET_LABELS[m]}</option>)}
          </select>
          <input className="admin-field w-32 px-2 py-1" placeholder="kwota zł" inputMode="decimal" value={ad.gross} onChange={(e) => setAd({ ...ad, gross: e.target.value })} />
          <input className="admin-field w-56 px-2 py-1" placeholder="opis (np. kampania stolatci_de_pl)" value={ad.note} onChange={(e) => setAd({ ...ad, note: e.target.value })} />
          <button className="admin-secondary px-3 py-1" disabled={busy || !ad.gross}>Dodaj</button>
        </form>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold">Kurs USD do kosztów produkcji</h3>
        <form className="flex items-center gap-2" onSubmit={(e) => {
          e.preventDefault();
          const value = Number(new FormData(e.currentTarget).get("usd")?.toString().replace(",", "."));
          void send({ action: "usd_pln", rate: value });
        }}>
          <input name="usd" className="admin-field w-24 px-2 py-1" defaultValue={String(s.usdPln).replace(".", ",")} inputMode="decimal" />
          <span>zł za 1 USD</span>
          <button className="admin-secondary px-3 py-1" disabled={busy}>Zapisz</button>
        </form>
      </div>
    </div>
  );
}
