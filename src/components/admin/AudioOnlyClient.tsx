"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { OrderForm } from "@/components/generator/OrderForm";

export interface AudioOnlySong {
  id: string;
  recipient: string;
  occasion: string;
  title: string | null;
  state: string;
  error: string | null;
  createdAt: string;
  download: string | null;
  listen: string | null;
}

/** The form (a new key after each song, so it starts empty) and the songs, refreshed while any is being made. */
export function AudioOnlyClient({ songs }: { songs: AudioOnlySong[] }) {
  const router = useRouter();
  const [formKey, setFormKey] = useState(0);
  const working = songs.some((s) => s.state !== "completed" && s.state !== "failed");

  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [working, router]);

  return (
    <>
      <div className="gift-site rounded-2xl p-3 sm:p-6">
        <OrderForm key={formKey} admin audioOnly onCreated={() => { setFormKey((k) => k + 1); router.refresh(); }} />
      </div>
      <section className="space-y-3">
        <h2 className="text-xl font-extrabold">Piosenki</h2>
        {songs.length === 0 && <p className="admin-muted text-sm">Jeszcze nic. Wypełnij formularz powyżej.</p>}
        {songs.map((s) => (
          <div key={s.id} className="admin-card rounded-xl border border-[var(--line)] p-4 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">{s.title ? `„${s.title}”` : "Piosenka"} · {s.recipient} · {s.occasion}</p>
              <p className="admin-muted text-xs">{new Date(s.createdAt).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}</p>
            </div>
            {s.download ? (
              <div className="flex flex-wrap items-center gap-3">
                {s.listen && <audio controls preload="none" src={s.listen} className="max-w-full" />}
                <a href={s.download} className="admin-primary px-4 py-2 text-sm">Pobierz MP3</a>
              </div>
            ) : s.error ? (
              <p className="text-sm text-red-600">{s.error}</p>
            ) : (
              <p className="admin-muted text-sm">Tworzę tekst i muzykę… (strona odświeża się sama)</p>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
