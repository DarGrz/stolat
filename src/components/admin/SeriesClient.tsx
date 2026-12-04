"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { SeriesItem } from "@/lib/film-series";

export interface SeriesStartedFilm extends SeriesItem {
  /** Production state of its order, and the YouTube film once uploaded. */
  state: string | null;
  youtubeId: string | null;
}

const fieldClass = "admin-field w-full px-3 py-2 text-sm";
const labelClass = "block text-sm font-semibold mb-1";
const time = (iso: string) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const STATE: Record<string, string> = { completed: "gotowy", published: "gotowy", email_sending: "gotowy", email_failed: "gotowy (bez e-maila)", failed: "błąd" };

/** "Seria filmów": names planned at fixed times each day; the runner makes and publishes them. */
export function SeriesClient({ planned, started, today }: { planned: SeriesItem[]; started: SeriesStartedFilm[]; today: string }) {
  const router = useRouter();
  const [names, setNames] = useState("");
  const [times, setTimes] = useState("9:00, 13:00, 18:00");
  const [startDay, setStartDay] = useState(today);
  const [occasion, setOccasion] = useState<"urodziny" | "imieniny">("urodziny");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const send = async (key: string, body: object, done: (data: { planned?: number }) => string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/series", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string; planned?: number };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setNotice(done(data));
      if (key === "plan") setNames("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(null);
    }
  };

  const perDay = times.split(/[\s,;]+/).filter(Boolean).length;
  const count = names.split(/[\n,;]+/).filter((n) => n.trim().length >= 2).length;

  return (
    <div className="space-y-6">
      {(error || notice) && <p className={`admin-card rounded-xl p-4 text-sm ${error ? "text-red-700" : "text-green-700"}`}>{error ?? notice}</p>}

      <form className="admin-card rounded-xl p-5 space-y-4" onSubmit={(e) => {
        e.preventDefault();
        void send("plan", { action: "plan", names, times, startDay, occasion }, (d) => `Zaplanowano ${d.planned ?? 0} filmów.`);
      }}>
        <h2 className="text-lg font-extrabold">Zaplanuj filmy</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:row-span-3">
            <label className={labelClass} htmlFor="series-names">Imiona (jedno w linii)</label>
            <textarea id="series-names" className={`${fieldClass} min-h-48`} value={names} onChange={(e) => setNames(e.target.value)}
              placeholder={"Anna\nPiotr\nKasia\nTomek"} />
          </div>
          <div>
            <label className={labelClass} htmlFor="series-times">Godziny publikacji każdego dnia</label>
            <input id="series-times" className={fieldClass} value={times} onChange={(e) => setTimes(e.target.value)} placeholder="9:00, 13:00, 18:00" />
          </div>
          <div>
            <label className={labelClass} htmlFor="series-start">Od dnia</label>
            <input id="series-start" type="date" className={fieldClass} value={startDay} min={today} onChange={(e) => setStartDay(e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor="series-occasion">Okazja</label>
            <select id="series-occasion" className={fieldClass} value={occasion} onChange={(e) => setOccasion(e.target.value as "urodziny" | "imieniny")}>
              <option value="urodziny">Urodziny</option>
              <option value="imieniny">Imieniny</option>
            </select>
          </div>
        </div>
        <p className="admin-muted text-sm">
          Każdy film losuje nastrój i prezent (tort, balony, niespodzianka albo muzycy; bez wokalistów) i idzie na YouTube i Facebooka.
          Film startuje o swojej godzinie, gdy nic innego się nie robi: zamówienia klientów zawsze mają pierwszeństwo, więc publikacja bywa kilkanaście minut później.
          {count > 0 && perDay > 0 && <> <b>{count} filmów, {perDay} dziennie: ok. {Math.ceil(count / perDay)} dni, koszt ok. {(count * 2.2).toFixed(0)} $.</b></>}
        </p>
        <button className="admin-primary px-4 py-2 text-sm" disabled={busy !== null || !count}>{busy === "plan" ? "Planuję…" : "Zaplanuj"}</button>
      </form>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">Zaplanowane · {planned.length}</h2>
          {planned.length > 0 && <button type="button" className="admin-secondary px-3 py-1 text-xs" disabled={busy !== null}
            onClick={() => { if (confirm(`Usunąć wszystkie ${planned.length} zaplanowane filmy?`)) void send("all", { action: "remove" }, () => "Usunięto zaplanowane filmy."); }}>
            Usuń wszystkie
          </button>}
        </div>
        {planned.length ? (
          <ul className="text-sm divide-y divide-[var(--line)]">
            {planned.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-1">
                <span><span className="admin-muted">{time(p.scheduledFor)}</span> · <b>{p.recipientName}</b> <span className="admin-muted">({p.occasion})</span></span>
                <button type="button" className="admin-secondary px-2 py-0.5 text-xs" disabled={busy !== null}
                  onClick={() => void send(p.id, { action: "remove", id: p.id }, () => `Usunięto: ${p.recipientName}.`)}>
                  {busy === p.id ? "…" : "Usuń"}
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="admin-muted text-sm">Nic nie czeka.</p>}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-extrabold">Ostatnio zrobione</h2>
        {started.length ? (
          <ul className="text-sm divide-y divide-[var(--line)]">
            {started.map((s) => (
              <li key={s.id} className="py-1">
                <span className="admin-muted">{time(s.startedAt!)}</span> · <b>{s.recipientName}</b>{" "}
                <span className="admin-muted">· {s.error ? `błąd: ${s.error}` : s.state ? STATE[s.state] ?? "w produkcji" : "—"}</span>
                {s.youtubeId && <> · <a className="underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(s.youtubeId)}`} target="_blank" rel="noreferrer">YouTube</a></>}
              </li>
            ))}
          </ul>
        ) : <p className="admin-muted text-sm">Jeszcze nic.</p>}
      </section>
    </div>
  );
}
