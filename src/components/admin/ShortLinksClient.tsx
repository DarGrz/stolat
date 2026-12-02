"use client";

import { useState } from "react";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";

export interface ShortLink {
  token: string;
  recipientName: string;
  createdAt: string;
  shortId: string;
  fullId: string;
  fullTitle: string;
  linkedAt: string | null;
}

const studioEdit = (id: string) => `https://studio.youtube.com/video/${encodeURIComponent(id)}/edit`;
const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
const shortUrl = (id: string) => `https://www.youtube.com/shorts/${encodeURIComponent(id)}`;
const thumb = (id: string) => `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`;

export function ShortLinksClient({ initial }: { initial: ShortLink[] }) {
  const [links, setLinks] = useState(initial);
  const [filter, setFilter] = useState<"todo" | "all">("todo");
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const todo = links.filter((l) => !l.linkedAt).length;
  const shown = filter === "todo" ? links.filter((l) => !l.linkedAt) : links;

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    } catch {
      setError("Nie udało się skopiować — zaznacz i skopiuj ręcznie.");
    }
  };

  const mark = async (link: ShortLink, linked: boolean) => {
    setBusy(link.token);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(link.token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "short_related", linked }),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { error?: string; relatedLinkedAt?: string | null };
      if (!res.ok) throw new Error(data.error || "Nie udało się zapisać.");
      setLinks((all) => all.map((l) => (l.token === link.token ? { ...l, linkedAt: data.relatedLinkedAt ?? null } : l)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nie udało się zapisać.");
    } finally {
      setBusy(null);
    }
  };

  const button = "admin-secondary px-3 py-1.5 text-xs font-semibold whitespace-nowrap";

  return (
    <section className="admin-card rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{todo ? `Do powiązania: ${todo}` : "Wszystkie Shorty są powiązane"}</h2>
        <div className="flex gap-2">
          <button type="button" onClick={() => setFilter("todo")} className={filter === "todo" ? "admin-primary px-3 py-1.5 text-sm" : "admin-secondary px-3 py-1.5 text-sm"}>
            Do zrobienia
          </button>
          <button type="button" onClick={() => setFilter("all")} className={filter === "all" ? "admin-primary px-3 py-1.5 text-sm" : "admin-secondary px-3 py-1.5 text-sm"}>
            Wszystkie ({links.length})
          </button>
        </div>
      </div>
      {error ? <p className="text-sm text-red-800">{error}</p> : null}
      {shown.length === 0 ? (
        <p className="admin-muted text-sm">{links.length ? "Nic do zrobienia." : "Nie ma jeszcze Shortów z pełnym filmem na YouTube."}</p>
      ) : (
        <ul className="divide-y divide-[var(--line)]">
          {shown.map((l) => (
            <li key={l.token} className="flex flex-wrap items-center gap-4 py-4">
              <a href={shortUrl(l.shortId)} target="_blank" rel="noopener noreferrer" className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element -- YouTube thumbnail */}
                <img src={thumb(l.shortId)} alt="" className="h-16 w-28 rounded-md object-cover" />
              </a>
              <div className="min-w-0 flex-1">
                <p className="font-bold">
                  {l.recipientName}
                  <span className="admin-muted ml-2 text-xs font-normal">{new Date(l.createdAt).toLocaleDateString("pl-PL")}</span>
                </p>
                <p className="admin-muted truncate text-sm">
                  Pełny film:{" "}
                  <a href={watchUrl(l.fullId)} target="_blank" rel="noopener noreferrer" className="underline">
                    {l.fullTitle || l.fullId}
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a href={studioEdit(l.shortId)} target="_blank" rel="noopener noreferrer" className="admin-primary px-3 py-1.5 text-xs font-semibold whitespace-nowrap">
                  1. Otwórz Shorta w Studio ↗
                </a>
                {l.fullTitle ? (
                  <button type="button" onClick={() => copy(`${l.token}:t`, l.fullTitle)} className={button}>
                    {copied === `${l.token}:t` ? "Skopiowano ✓" : "2. Kopiuj tytuł filmu"}
                  </button>
                ) : null}
                <button type="button" onClick={() => copy(`${l.token}:u`, watchUrl(l.fullId))} className={button}>
                  {copied === `${l.token}:u` ? "Skopiowano ✓" : "Kopiuj link filmu"}
                </button>
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <input
                    type="checkbox"
                    checked={Boolean(l.linkedAt)}
                    disabled={busy === l.token}
                    onChange={(e) => mark(l, e.target.checked)}
                    className="h-4 w-4"
                  />
                  3. Powiązane
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
