"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";

export interface DailySongView {
  date: string;
  slot: string;
  title: string;
  state: "producing" | "skipped" | "failed";
  error: string | null;
  orderId: string | null;
  productionState: string | null;
  publishAt: string | null;
  held: boolean;
  tip: string | null;
  lyrics: string | null;
  imageUrl: string | null;
  shortUrl: string | null;
  filmUrl: string | null;
  youtubeUrl: string | null;
  youtubeShortUrl: string | null;
  social: Array<{ kind: string; state: string; error: string | null }>;
}

const SOCIAL: Record<string, string> = { video: "Facebook (cała)", reel: "Facebook Reels", instagram: "Instagram", tiktok: "TikTok" };
const SOCIAL_STATE: Record<string, string> = { pending: "czeka", uploading: "wysyłam…", submitted: "✓", failed: "błąd", needs_review: "do sprawdzenia" };

function stateLabel(s: DailySongView): string {
  if (s.state === "skipped") return "pominięta";
  if (s.state === "failed") return "błąd";
  const p = s.productionState;
  if (p === "failed") return "błąd produkcji";
  if (s.youtubeUrl) return "opublikowana";
  if (p === "video_review") {
    if (s.held) return "gotowa — czeka na „Publikuj teraz”";
    return `gotowa — wyjdzie o ${s.publishAt ? new Date(s.publishAt).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Warsaw" }) : "swojej godzinie"}`;
  }
  if (p === "youtube_uploading") return "wysyłam na YouTube…";
  return "w produkcji (tekst, muzyka, obraz, montaż)…";
}

/** "Piosenki dnia": the switch, today's songs, the topics and the music style. */
export function DailySongsClient({ enabled, topicsText, topicCount, unused, next, musicStyle, songs }: {
  enabled: boolean;
  topicsText: string;
  topicCount: number;
  unused: number;
  next: string[];
  musicStyle: string;
  songs: DailySongView[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [topics, setTopics] = useState(topicsText);
  const [style, setStyle] = useState(musicStyle);
  const [editing, setEditing] = useState(false);

  // The runner works in the background: refresh every 20 s (not while the topics are being edited).
  useEffect(() => {
    if (editing) return;
    const t = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [router, editing]);

  const send = async (key: string, body: object, done: string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/daily-songs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setNotice(done);
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {(error || notice) && <p className={`admin-card rounded-xl p-4 text-sm ${error ? "text-red-700" : "text-green-700"}`}>{error ?? notice}</p>}

      {unused === 0 && (
        <p className="admin-card rounded-xl p-4 text-sm text-amber-800">
          ⚠️ Wszystkie tematy mają już swoje piosenki — kolejne powtarzają tematy od początku listy. Dopisz nowe tematy poniżej.
        </p>
      )}
      {unused > 0 && unused <= 3 && (
        <p className="admin-card rounded-xl p-4 text-sm text-amber-800">⚠️ Zostało tylko {unused} nieużytych tematów (na ok. {unused === 3 ? "1 dzień" : "mniej niż dzień"}). Dopisz nowe.</p>
      )}

      <section className="admin-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">{enabled ? "🟢 Piosenki dnia włączone" : "⚫ Piosenki dnia wyłączone"}</h2>
          <p className="admin-muted text-sm">
            {enabled
              ? "Każda piosenka robi się ok. 2 godziny przed swoją porą i wychodzi o niej: YouTube, Facebook, Instagram, TikTok."
              : "Nic nie jest publikowane. Możesz zrobić próbną piosenkę — poczeka tutaj, aż ją opublikujesz."}
          </p>
          {next.length > 0 && <p className="admin-muted text-xs mt-1">Następne tematy: {next.join(" · ")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="admin-secondary px-4 py-2 text-sm" disabled={busy !== null}
            onClick={() => send("test", { action: "test" }, "Zlecone — próbna piosenka będzie gotowa za ok. 15–30 minut i poczeka tutaj na publikację.")}>
            {busy === "test" ? "…" : "🎵 Zrób próbną piosenkę"}
          </button>
          <button type="button" className="admin-primary px-4 py-2 text-sm" disabled={busy !== null}
            onClick={() => {
              if (!enabled && !confirm("Włączyć codzienne piosenki (3 dziennie) na YouTube, Facebooku, Instagramie i TikToku?")) return;
              void send("enabled", { action: "enabled", enabled: !enabled }, enabled ? "Wyłączone." : "Włączone — pierwsza piosenka zacznie się robić ok. 2 godziny przed najbliższą porą.");
            }}>
            {busy === "enabled" ? "…" : enabled ? "Wyłącz" : "Włącz piosenki dnia"}
          </button>
        </div>
      </section>

      <section className="admin-card rounded-xl p-5 space-y-4">
        <h2 className="text-lg font-extrabold">Dziś i wczoraj</h2>
        {songs.length ? (
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {songs.map((s) => (
              <figure key={`${s.date}-${s.slot}`} className="space-y-2">
                {s.shortUrl
                  ? <video src={s.shortUrl} controls playsInline preload="metadata" poster={s.imageUrl ?? undefined} className="w-full rounded-lg border border-[var(--line)]" />
                  : s.imageUrl
                    // eslint-disable-next-line @next/next/no-img-element -- a signed Storage link, shown as is
                    ? <img src={s.imageUrl} alt={s.title} className="w-full rounded-lg border border-[var(--line)]" />
                    : <div className="aspect-[9/16] rounded-lg bg-[var(--line)]" />}
                <figcaption className="text-sm space-y-1">
                  <div><b>{s.date.slice(5).split("-").reverse().join(".")} {s.slot}</b> · {s.title || "—"}</div>
                  <div className={`text-xs ${s.state === "failed" || s.productionState === "failed" ? "text-red-700" : "admin-muted"}`}>{stateLabel(s)}</div>
                  {s.tip && <div className="text-xs">💡 {s.tip}</div>}
                  <div className="text-xs flex flex-wrap gap-x-2">
                    {s.youtubeUrl && <a className="underline" href={s.youtubeUrl} target="_blank" rel="noreferrer">YouTube</a>}
                    {s.youtubeShortUrl && <a className="underline" href={s.youtubeShortUrl} target="_blank" rel="noreferrer">Short</a>}
                    {s.filmUrl && <a className="underline" href={s.filmUrl} target="_blank" rel="noreferrer">cały film (16:9)</a>}
                    {s.social.map((p) => <span key={p.kind} title={p.error ?? undefined}>{SOCIAL[p.kind] ?? p.kind} {SOCIAL_STATE[p.state] ?? p.state}</span>)}
                  </div>
                  {s.error && s.productionState !== "completed" && !s.youtubeUrl && <div className="text-xs text-red-700">{s.error}</div>}
                  {s.lyrics && (
                    <details className="text-xs"><summary className="cursor-pointer">Tekst</summary><pre className="whitespace-pre-wrap font-sans mt-1">{s.lyrics}</pre></details>
                  )}
                  {s.orderId && !s.youtubeUrl && s.state === "producing" && s.productionState !== "failed" && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" className="admin-primary px-3 py-1 text-xs" disabled={busy !== null}
                        onClick={() => {
                          if (!confirm(`Opublikować „${s.title}” teraz (YouTube, Facebook, Instagram, TikTok)?${s.productionState === "video_review" ? "" : " Wyjdzie od razu, gdy film będzie gotowy."}`)) return;
                          void send(`publish-${s.orderId}`, { action: "publish", orderId: s.orderId }, "Publikuję — za chwilę pojawią się linki.");
                        }}>
                        {busy === `publish-${s.orderId}` ? "…" : "Publikuj teraz"}
                      </button>
                      {!s.held && (
                        <button type="button" className="admin-secondary px-3 py-1 text-xs" disabled={busy !== null}
                          onClick={() => void send(`hold-${s.orderId}`, { action: "hold", orderId: s.orderId }, "Wstrzymane — nie wyjdzie, dopóki nie klikniesz „Publikuj teraz”.")}>
                          {busy === `hold-${s.orderId}` ? "…" : "Wstrzymaj"}
                        </button>
                      )}
                    </div>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : <p className="admin-muted text-sm">Dziś nie powstała jeszcze żadna piosenka.</p>}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Tematy ({topicCount}, nieużyte: {unused})</h2>
          <button type="button" className="admin-primary px-4 py-2 text-sm" disabled={busy !== null || topics === topicsText}
            onClick={() => void send("topics", { action: "topics", text: topics }, "Tematy zapisane.")}>
            {busy === "topics" ? "…" : "Zapisz tematy"}
          </button>
        </div>
        <p className="admin-muted text-xs">
          Jeden temat w linii: <b>Tytuł | o czym jest piosenka</b>. Tytuł to duży napis na filmie i pierwszy wers refrenu. Nowe tematy idą jako następne; gdy wszystkie mają już piosenkę, lista leci od początku.
        </p>
        <textarea value={topics} onChange={(e) => { setTopics(e.target.value); setEditing(true); }} rows={Math.min(30, Math.max(8, topics.split("\n").length + 2))}
          className="w-full rounded-lg border border-[var(--line)] p-3 text-sm font-mono" />
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">Styl muzyki</h2>
          <button type="button" className="admin-secondary px-4 py-2 text-sm" disabled={busy !== null || style === musicStyle}
            onClick={() => void send("style", { action: "style", musicStyle: style }, "Styl zapisany.")}>
            {busy === "style" ? "…" : "Zapisz styl"}
          </button>
        </div>
        <p className="admin-muted text-xs">Opis dla Suno (po angielsku działa najlepiej). Wokal kobiecy i męski na zmianę.</p>
        <textarea value={style} onChange={(e) => { setStyle(e.target.value); setEditing(true); }} rows={3}
          className="w-full rounded-lg border border-[var(--line)] p-3 text-sm" />
      </section>
    </div>
  );
}
