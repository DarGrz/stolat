"use client";

import { useState } from "react";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { FormOptions } from "@/lib/form-options";

const ITEMS: { key: keyof FormOptions; label: string }[] = [
  { key: "characters", label: "Postacie" },
  { key: "surprise", label: "Niespodzianka" },
];

/** Admin: which gift tiles ("Wybierz prezent w teledysku") the order form shows. */
export function FormOptionsSwitch({ options }: { options: FormOptions }) {
  const [current, setCurrent] = useState(options);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (key: keyof FormOptions) => {
    if (busy) return;
    const next = { ...current, [key]: !current[key] };
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/form-options", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setCurrent(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="admin-card rounded-xl p-5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Formularz · prezent w teledysku</h2>
        <div className="flex flex-wrap gap-2">
          {ITEMS.map((item) => (
            <button key={item.key} type="button" disabled={busy} onClick={() => void toggle(item.key)}
              className={`${current[item.key] ? "admin-primary" : "admin-secondary"} px-3 py-1.5 text-sm`}>
              {item.label}: {current[item.key] ? "widoczne" : "ukryte"}
            </button>
          ))}
        </div>
      </div>
      <p className="admin-muted text-xs">Kliknij, żeby pokazać lub ukryć kafelek w kroku „Wybierz prezent w teledysku”. Zmiana widoczna w formularzu w ciągu ok. 30 s.</p>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </section>
  );
}
