"use client";

import { useEffect, useState } from "react";
import type { Balance } from "@/lib/admin/balances";

/** "Stan kont": credits and money left with our providers (read when the panel opens). */
export function AdminBalances() {
  const [balances, setBalances] = useState<Balance[] | null>(null);
  const [error, setError] = useState("");

  /** Reads the balances (the request goes out first; state changes only with the answer). */
  function load() {
    fetch("/api/admin/balances", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { balances?: Balance[]; error?: string };
        if (!res.ok || !data.balances) throw new Error(data.error || `HTTP ${res.status}`);
        setError("");
        setBalances(data.balances);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Nie udało się odczytać."));
  }

  useEffect(load, []);

  return (
    <section className="admin-card rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Stan kont</h2>
        <button type="button" onClick={() => { setBalances(null); setError(""); load(); }} className="admin-secondary px-3 py-1 text-sm">Odśwież</button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!balances && !error && <p className="admin-muted text-sm">Sprawdzam konta…</p>}
      {balances && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {balances.map((b) => (
          <a key={b.name} href={b.url} target="_blank" rel="noreferrer"
            className={`block rounded-xl border p-3 text-sm ${b.low ? "border-red-400 bg-red-50" : "border-[var(--line)]"}`}>
            <div className="font-semibold">{b.name}{b.low && <span className="ml-2 text-red-700">· mało!</span>}</div>
            {b.value && <div className="text-base font-extrabold mt-1">{b.value}</div>}
            {b.detail && <div className="admin-muted text-xs mt-1 break-words">{b.detail}</div>}
            {b.error && <div className="admin-muted text-xs mt-1 break-words">{b.error}</div>}
          </a>
        ))}
      </div>}
    </section>
  );
}
