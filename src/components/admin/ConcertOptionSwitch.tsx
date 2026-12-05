"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { ConcertOptionMode } from "@/lib/concert-option";

const OPTIONS: { mode: ConcertOptionMode; label: string; hint: string }[] = [
  { mode: "open", label: "Przyjmuję zgłoszenia", hint: "W podsumowaniu zamówienia można zaznaczyć „Dodaj do Koncertu Życzeń” (+29,99 zł)." },
  { mode: "paused", label: "Za dużo zgłoszeń (szare)", hint: "Opcja jest widoczna, ale szara: „Chwilowo za dużo zgłoszeń — opcja niedostępna”." },
  { mode: "hidden", label: "Ukryj opcję", hint: "Formularz w ogóle nie pokazuje opcji koncertu." },
];

/** Admin: whether the order form offers the paid "Koncert Życzeń" extra now. */
export function ConcertOptionSwitch({ mode, waiting }: { mode: ConcertOptionMode; waiting: number }) {
  const router = useRouter();
  const [current, setCurrent] = useState(mode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async (next: ConcertOptionMode) => {
    if (next === current || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/concert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "option", mode: next }) });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setCurrent(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={`admin-card rounded-xl p-5 space-y-2 ${current === "open" ? "" : "border-2 border-amber-500"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Opcja w zamówieniu · +29,99 zł <span className="admin-muted text-sm font-semibold">· czeka {waiting}</span></h2>
        <div className="flex flex-wrap gap-2">
          {OPTIONS.map((o) => (
            <button key={o.mode} type="button" disabled={busy} onClick={() => void choose(o.mode)}
              className={`${current === o.mode ? "admin-primary" : "admin-secondary"} px-3 py-1.5 text-sm`}>
              {o.label}
            </button>
          ))}
        </div>
      </div>
      <p className="admin-muted text-xs">{OPTIONS.find((o) => o.mode === current)?.hint} Zmiana widoczna w formularzu w ciągu ok. 30 s.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
