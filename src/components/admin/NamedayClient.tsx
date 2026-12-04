"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { NamedayCard, NamedayDay } from "@/lib/nameday-posts";

export interface NamedayUpcoming {
  date: string;
  label: string;
  cards: Pick<NamedayCard, "slot" | "gender" | "name">[];
}

const STATE: Record<NamedayCard["state"], string> = {
  ready: "czeka na swoją godzinę",
  publishing: "publikuję…",
  published: "opublikowano",
  failed: "błąd",
  skipped: "pominięto",
};

/** "Dziś imieniny": the switch, today's cards with their state, and the names of the next days. */
export function NamedayClient({ enabled, prepareRequested, today, upcoming }: {
  enabled: boolean;
  prepareRequested: boolean;
  today: (Omit<NamedayDay, "cards"> & { cards: (NamedayCard & { imageUrl: string | null })[] }) | null;
  upcoming: NamedayUpcoming[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The runner works in the background: refresh every 20 s to show new cards and states.
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 20_000);
    return () => clearInterval(t);
  }, [router]);

  const send = async (key: string, body: object, done: string) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/nameday-posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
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

  return (
    <div className="space-y-6">
      {(error || notice) && <p className={`admin-card rounded-xl p-4 text-sm ${error ? "text-red-700" : "text-green-700"}`}>{error ?? notice}</p>}

      <section className="admin-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">{enabled ? "🟢 Codzienne posty włączone" : "⚫ Codzienne posty wyłączone"}</h2>
          <p className="admin-muted text-sm">
            {enabled
              ? "Karty robią się same od 4:00 (tła z ChatGPT według pory roku i pogody), a każda wychodzi o swojej godzinie."
              : "Nic nie jest publikowane. Możesz przygotować dzisiejsze karty i zobaczyć je tutaj."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="admin-secondary px-4 py-2 text-sm" disabled={busy !== null || prepareRequested}
            onClick={() => send("prepare", { action: "prepare" }, "Zlecone — karty pojawią się tutaj w ciągu ok. 2–3 minut.")}>
            {prepareRequested ? "Przygotowuję…" : busy === "prepare" ? "…" : today ? "🔄 Zrób dzisiejsze karty od nowa" : "🎨 Przygotuj dzisiejsze karty"}
          </button>
          <button type="button" className="admin-primary px-4 py-2 text-sm" disabled={busy !== null}
            onClick={() => {
              if (!enabled && !confirm("Włączyć codzienne publikowanie kart na Facebooku i Instagramie?")) return;
              void send("enabled", { action: "enabled", enabled: !enabled }, enabled ? "Wyłączone." : "Włączone — karty będą wychodzić codziennie od 6:00.");
            }}>
            {busy === "enabled" ? "…" : enabled ? "Wyłącz" : "Włącz codzienne posty"}
          </button>
        </div>
      </section>

      <section className="admin-card rounded-xl p-5 space-y-4">
        <h2 className="text-lg font-extrabold">Dzisiaj</h2>
        {today?.error && <p className="text-sm text-red-700">Nie udało się przygotować kart: {today.error}</p>}
        {today?.mood && <p className="admin-muted text-xs">Klimat tła: {today.mood}</p>}
        {today && today.cards.length ? (
          <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
            {today.cards.map((c) => (
              <figure key={c.slot} className="space-y-2">
                {c.imageUrl
                  // eslint-disable-next-line @next/next/no-img-element -- a signed Storage link, shown as is
                  ? <a href={c.imageUrl} target="_blank" rel="noreferrer"><img src={c.imageUrl} alt={`Karta: ${c.name}`} className="w-full rounded-lg border border-[var(--line)]" /></a>
                  : <div className="aspect-[9/16] rounded-lg bg-[var(--line)]" />}
                <figcaption className="text-sm">
                  <b>{c.slot}</b> · {c.name}
                  <span className={`block text-xs ${c.state === "failed" ? "text-red-700" : "admin-muted"}`}>
                    {STATE[c.state]}
                    {c.facebookPostId && <> · <a className="underline" href={`https://www.facebook.com/${encodeURIComponent(c.facebookPostId)}`} target="_blank" rel="noreferrer">Facebook</a></>}
                    {c.instagramId && " · Instagram ✓"}
                  </span>
                  {c.error && <span className="block text-xs text-red-700">{c.error}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : !today?.error && <p className="admin-muted text-sm">Dzisiejsze karty nie są jeszcze gotowe.</p>}
      </section>

      <section className="admin-card rounded-xl p-5 space-y-3">
        <h2 className="text-lg font-extrabold">Najbliższe dni</h2>
        <ul className="text-sm divide-y divide-[var(--line)]">
          {upcoming.map((d) => (
            <li key={d.date} className="py-1.5">
              <b>{d.label}</b>{" "}
              <span className="admin-muted">·</span>{" "}
              {d.cards.length ? d.cards.map((c) => `${c.slot} ${c.name}`).join(" · ") : <span className="admin-muted">brak popularnych imion</span>}
            </li>
          ))}
        </ul>
        <p className="admin-muted text-xs">Imiona z kalendarza imienin, wybierane według liczby osób w rejestrze PESEL. Popularne imiona (np. Jan, Maria) tylko w ich główny dzień.</p>
      </section>
    </div>
  );
}
