"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { ConcertControl, ConcertPlay } from "@/lib/concert";

export interface ConcertFilm {
  id: string;
  title: string;
  recipient: string;
  details: string;
  customer: boolean;
  /** Paid "Koncert Życzeń" extra. */
  concert: boolean;
  deliveredAt: string;
  plays: number;
  lastPlayedAt: string | null;
  excluded: boolean;
  youtubeId: string | null;
}

const ONLINE_MS = 30_000;
/** "3 h 12 min" / "8 min". */
const left = (ms: number) => {
  const min = Math.max(1, Math.ceil(ms / 60_000));
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
};
const time = (iso: string) => new Date(iso).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function ConcertClient({ films, control, plays, channelId }: { films: ConcertFilm[]; control: ConcertControl | null; plays: ConcertPlay[]; channelId: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Live view: the heartbeat comes every 5 s, so refresh the page data every 10 s.
  useEffect(() => {
    const t = setInterval(() => { setNow(Date.now()); router.refresh(); }, 10_000);
    return () => clearInterval(t);
  }, [router]);

  const byId = new Map(films.map((f) => [f.id, f]));
  const online = control?.heartbeatAt ? now - new Date(control.heartbeatAt).getTime() < ONLINE_MS : false;
  const paused = Boolean(control?.pausedAt);
  const [preview, setPreview] = useState(false);
  const [timerHours, setTimerHours] = useState(24);
  const stopMs = control?.stopAt ? new Date(control.stopAt).getTime() : 0;
  const timerOn = stopMs > now;
  const playing = control?.playingOrderId ? byId.get(control.playingOrderId) : undefined;
  const queue = films.filter((f) => f.customer && f.concert && !f.plays && !f.excluded).sort((a, b) => a.deliveredAt.localeCompare(b.deliveredAt));

  const send = async (key: string, body: object, done: string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/concert", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setNotice(done);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(null);
    }
  };

  const label = (f?: ConcertFilm) => (f ? `${f.recipient}${f.title ? ` — „${f.title}”` : ""}` : "film spoza listy");

  return (
    <div className="space-y-6">
      {(error || notice) && <p className={`admin-card rounded-xl p-4 text-sm ${error ? "text-red-700" : "text-green-700"}`}>{error ?? notice}</p>}

      <section className="admin-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold">
            {online ? "🟢 Nadaje" : "⚫ Streamer wyłączony"}
            <span className="admin-muted text-sm font-semibold ml-2">
              {control?.heartbeatAt ? `ostatni sygnał ${time(control.heartbeatAt)}` : "jeszcze nie łączył się"}
            </span>
            {!online && <span className="block text-sm font-semibold text-[var(--muted,#6a5459)]">Opcja „Koncert Życzeń” jest teraz ukryta w formularzu zamówienia (wraca sama ok. 15 s po starcie transmisji).</span>}
          </h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="admin-secondary px-4 py-2 text-sm" disabled={busy !== null}
              onClick={() => send("pause", { action: "pause", paused: !paused }, paused
                ? "Wznawiam — piosenka przerwana pauzą zagra od początku."
                : "Pauza — w ciągu kilku sekund na transmisji pojawi się plansza przerwy.")}>
              {busy === "pause" ? "…" : paused ? "▶ Wznów" : "⏸ Pauza"}
            </button>
            <button type="button" className="admin-primary px-4 py-2 text-sm" disabled={!online || paused || busy !== null}
              onClick={() => send("skip", { action: "skip" }, "Pomijam — streamer przełączy w ciągu kilku sekund.")}>
              {busy === "skip" ? "Pomijam…" : "⏭ Pomiń piosenkę"}
            </button>
          </div>
        </div>
        {paused && <p className="text-sm font-semibold text-amber-700">⏸ Pauza od {time(control!.pausedAt!)} — na transmisji plansza przerwy, kolejka czeka.</p>}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {timerOn ? <>
            <span className="font-semibold">⏱ Transmisja wyłączy się sama o {time(control!.stopAt!)} <span className="admin-muted">(za {left(stopMs - now)})</span></span>
            <button type="button" className="admin-secondary px-3 py-1 text-xs" disabled={busy !== null}
              onClick={() => send("timer", { action: "timer", hours: null }, "Timer wyłączony — transmisja trwa, aż ją zatrzymasz.")}>
              {busy === "timer" ? "…" : "Anuluj timer"}
            </button>
          </> : <>
            <label htmlFor="concert-timer" className="font-semibold">⏱ Wyłącz transmisję za</label>
            <select id="concert-timer" className="admin-field px-2 py-1 text-sm" value={timerHours} onChange={(e) => setTimerHours(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h} h</option>)}
            </select>
            <button type="button" className="admin-secondary px-3 py-1 text-xs" disabled={busy !== null}
              onClick={() => send("timer", { action: "timer", hours: timerHours }, `Timer ustawiony — streamer zakończy transmisję za ${timerHours} h.`)}>
              {busy === "timer" ? "…" : "Ustaw timer"}
            </button>
            {control?.stopAt && <span className="admin-muted text-xs">ostatnio wyłączona timerem o {time(control.stopAt)}</span>}
          </>}
        </div>
        <p className="text-sm">
          <b>Teraz gra:</b>{" "}
          {online && control?.playingOrderId
            ? <>{label(playing)}{control.playingSince && <span className="admin-muted"> · od {time(control.playingSince)}</span>}</>
            : <span className="admin-muted">{online ? "plansza przerwy" : "—"}</span>}
        </p>
        {channelId && (preview ? (
          <div className="space-y-2">
            <div className="aspect-video w-full max-w-3xl overflow-hidden rounded-xl bg-black">
              <iframe className="h-full w-full" title="Podgląd transmisji"
                src={`https://www.youtube.com/embed/live_stream?channel=${encodeURIComponent(channelId)}&autoplay=1&mute=1`}
                allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            </div>
            <p className="admin-muted text-xs">Podgląd z YouTube jest opóźniony o kilkanaście–kilkadziesiąt sekund. <button type="button" className="underline" onClick={() => setPreview(false)}>Ukryj podgląd</button></p>
          </div>
        ) : <button type="button" className="admin-secondary px-3 py-1 text-xs" onClick={() => setPreview(true)}>📺 Pokaż podgląd transmisji</button>)}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-extrabold">Kolejka · {queue.length}</h2>
        {queue.length ? (
          <ol className="list-decimal pl-5 text-sm space-y-1">
            {queue.map((f) => <li key={f.id}>{label(f)} <span className="admin-muted">· dostarczony {time(f.deliveredAt)}</span></li>)}
          </ol>
        ) : <p className="admin-muted text-sm">Pusto — grają losowe starsze filmy.</p>}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-extrabold">Ostatnio grane</h2>
        {plays.length ? (
          <ul className="text-sm space-y-1">
            {plays.map((p, i) => (
              <li key={`${p.orderId}-${p.startedAt}-${i}`}>
                <span className="admin-muted">{time(p.startedAt)}</span> · {label(byId.get(p.orderId))}{" "}
                <span className="admin-muted">({p.source === "queue" ? "kolejka" : "losowo"})</span>
              </li>
            ))}
          </ul>
        ) : <p className="admin-muted text-sm">Jeszcze nic nie grało.</p>}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-extrabold">Filmy w koncercie · {films.filter((f) => !f.excluded).length} z {films.length}</h2>
        <p className="admin-muted text-sm">Gotowe, publiczne na YouTube, z zgodą klienta (albo zrobione przez admina). „Nie graj” zdejmuje film z koncertu.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left admin-muted"><th className="py-1 pr-3">Film</th><th className="pr-3">Kto</th><th className="pr-3">Dostarczony</th><th className="pr-3">Grany</th><th /></tr></thead>
            <tbody>
              {films.map((f) => (
                <tr key={f.id} className={`border-t border-[var(--line)] align-top ${f.excluded ? "opacity-50" : ""}`}>
                  <td className="py-1 pr-3">
                    <b>{f.recipient}</b>{f.title && <> — „{f.title}”</>}
                    {f.details && <div className="admin-muted text-xs">{f.details}</div>}
                    {f.youtubeId && <a className="text-xs underline" href={`https://www.youtube.com/watch?v=${encodeURIComponent(f.youtubeId)}`} target="_blank" rel="noreferrer">YouTube</a>}
                  </td>
                  <td className="pr-3 whitespace-nowrap">{f.customer ? "klient" : "admin"}</td>
                  <td className="pr-3 whitespace-nowrap">{time(f.deliveredAt)}</td>
                  <td className="pr-3 whitespace-nowrap">{f.plays ? `${f.plays}× · ${time(f.lastPlayedAt!)}` : "—"}</td>
                  <td className="whitespace-nowrap">
                    <button type="button" className="admin-secondary px-3 py-1 text-xs" disabled={busy !== null}
                      onClick={() => send(f.id, { action: "exclude", orderId: f.id, excluded: !f.excluded }, f.excluded ? "Film wraca do koncertu." : "Film nie będzie grany.")}>
                      {busy === f.id ? "…" : f.excluded ? "Przywróć" : "Nie graj"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
