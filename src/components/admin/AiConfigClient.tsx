"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { AiConfigVersionSummary } from "@/lib/ai-config/store";
import type { PromptPreview } from "@/lib/ai-config/preview";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";

type Json = string | number | boolean | Json[] | { [key: string]: Json };

/** Polish names of the configuration sections and fields (unknown keys show their key). */
const LABELS: Record<string, string> = {
  models: "Modele AI", text: "Model tekstowy (OpenAI)", image: "Model obrazów (OpenAI)", imageQuality: "Jakość obrazów (low/medium/high/auto)",
  imageSize16x9: "Rozmiar obrazu 16:9", imageSize9x16: "Rozmiar obrazu 9:16", video: "Model animacji (Gemini)",
  geminiText: "Model tekstowy zapasowy (Gemini)", geminiImage: "Model obrazów zapasowy (Gemini)", music: "Model muzyki (Kie/Suno)",
  production: "Parametry produkcji", clipSeconds16x9: "Długość animacji 16:9 (s)", clipSeconds9x16: "Długość animacji 9:16 (s)",
  shortSeconds: "Długość Shorta (s)", shortsEnabled: "Shorty 9:16 włączone", storyScenesEnabled: "Sceny w teledysku włączone",
  lyricScenesEnabled: "Sceny z tekstu piosenki", sceneChecks: "Kontrola scen (anatomia, bez dzieci) z ponowieniem",
  lipSync: "Usta zgrane z refrenem (filmy z wokalistami)",
  scenePeople: "Postacie w grafikach scen (wyłączone: same miejsca i przedmioty)",
  fallbackNoPeople: "Scena bez ludzi (zapas po nieudanej kontroli)", lyricPicker: "Wybór obrazów z tekstu", lyricSubject: "Scena z tekstu (szablon)",
  noPeople: "Ludzie i zwierzęta w scenach", cardAttemptsPerLineup: "Próby grafiki (z postaciami, potem bez)", lyricsAttempts: "Próby tekstu piosenki",
  lyrics: "Tekst piosenki", system: "Prompt systemowy", bannedPhrases: "Zakazane frazy (jedna w wierszu)",
  input: "Wiadomość z danymi zamówienia", extra: "Dodatkowe wskazówki (z panelu)", fix: "Poprawka po nieudanej walidacji",
  duetPerspective: "Perspektywa duetu", recipients: "Odbiorcy", relation: "Relacja", perspective: "Perspektywa i ton",
  gemini: "Zapasowy generator tekstu (Gemini)", cardLines: "Odmiana linii dedykacji", instructions: "Instrukcje (jedna w wierszu)",
  youtubeMeta: "Opis YouTube", music_: "Muzyka", card: "Grafika kartki", animation: "Animacja", scenes: "Sceny teledysku",
  checks: "Kontrole grafiki", horizontal: "Postacie w 16:9", dedication: "Dedykacja", wishes: "Krótkie życzenia",
  performers: "Wykonawcy", backgrounds: "Tła (jedno w wierszu)", compositions: "Kompozycje (jedna w wierszu)",
  finishes: "Wykończenia (jedno w wierszu)", finales: "Finały (jeden w wierszu)", mood: "Klimat odbiorcy", occasion: "Okazja",
};

function label(key: string, path: string): string {
  if (key === "music" && path === "music") return "Style muzyczne";
  return LABELS[key] ?? key;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function setAt(root: Json, path: Array<string | number>, value: Json): Json {
  const copy = clone(root);
  let node = copy as Record<string | number, Json>;
  for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, Json>;
  node[path.at(-1)!] = value;
  return copy;
}

/** Changed leaf paths between two configurations (arrays compared as a whole). */
function diffPaths(a: Json | undefined, b: Json | undefined, path = ""): string[] {
  if (Array.isArray(a) || Array.isArray(b) || typeof a !== "object" || typeof b !== "object" || a === null || b === null) {
    return JSON.stringify(a) === JSON.stringify(b) ? [] : [path];
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((k) => diffPaths((a as Record<string, Json>)[k], (b as Record<string, Json>)[k], path ? `${path}.${k}` : k));
}

function Field({ name, path, value, onChange }: { name: string; path: Array<string | number>; value: Json; onChange: (path: Array<string | number>, v: Json) => void }) {
  const dotted = path.join(".");
  if (typeof value === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm py-1">
        <input type="checkbox" checked={value} onChange={(e) => onChange(path, e.target.checked)} className="h-4 w-4 accent-[#66102a]" />
        {label(name, dotted)}
      </label>
    );
  }
  if (typeof value === "number") {
    return (
      <label className="block text-sm py-1">
        <span className="font-semibold">{label(name, dotted)}</span>
        <input type="number" value={value} onChange={(e) => onChange(path, Number(e.target.value))} className="admin-field ml-2 w-28 px-2 py-1" />
      </label>
    );
  }
  if (typeof value === "string") {
    const long = value.length > 70 || value.includes("\n");
    return (
      <label className="block text-sm py-1">
        <span className="font-semibold">{label(name, dotted)}</span>
        <span className="admin-muted ml-2 text-xs">{dotted}</span>
        {long ? (
          <textarea value={value} onChange={(e) => onChange(path, e.target.value)} rows={Math.min(18, Math.max(3, Math.ceil(value.length / 110) + value.split("\n").length))}
            className="admin-field mt-1 w-full px-3 py-2 font-mono text-xs" />
        ) : (
          <input value={value} onChange={(e) => onChange(path, e.target.value)} className="admin-field mt-1 w-full px-3 py-1.5 font-mono text-xs" />
        )}
      </label>
    );
  }
  if (Array.isArray(value)) {
    const numeric = value.every((v) => typeof v === "number");
    return (
      <label className="block text-sm py-1">
        <span className="font-semibold">{label(name, dotted)}</span>
        <span className="admin-muted ml-2 text-xs">{dotted} · jeden element w wierszu</span>
        <textarea value={value.join("\n")} rows={Math.min(14, value.length + 1)}
          onChange={(e) => {
            const items = e.target.value.split("\n");
            onChange(path, numeric ? items.filter((x) => x.trim()).map(Number) : items);
          }}
          className="admin-field mt-1 w-full px-3 py-2 font-mono text-xs" />
      </label>
    );
  }
  return (
    <details className="rounded-lg border border-[var(--line)] px-3 py-2 my-2" open={path.length === 0}>
      <summary className="cursor-pointer font-bold">{label(name, dotted)}</summary>
      <div className="mt-2 space-y-1">
        {Object.entries(value).map(([k, v]) => <Field key={k} name={k} path={[...path, k]} value={v} onChange={onChange} />)}
      </div>
    </details>
  );
}

const SAMPLE_DEFAULT = { recipientName: "Grzesiek", recipientType: "tata", occasion: "urodziny", age: 50, sender: "Od dzieci", hobbies: "", performers: "duet" };

async function api<T>(url: string, init?: RequestInit): Promise<{ res: Response; data: T }> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  if (redirectIfSessionExpired(res)) throw new Error("Sesja wygasła.");
  return { res, data: (await res.json().catch(() => ({}))) as T };
}

export function AiConfigClient({ initialVersions }: { initialVersions: AiConfigVersionSummary[] }) {
  const [versions, setVersions] = useState(initialVersions);
  const active = versions.find((v) => v.status === "active");
  const [baseId, setBaseId] = useState<string | undefined>(active?.id);
  const [base, setBase] = useState<Json | null>(null);
  const [draft, setDraft] = useState<Json | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [sample, setSample] = useState<Record<string, string | number | null>>(SAMPLE_DEFAULT);
  const [preview, setPreview] = useState<PromptPreview | null>(null);
  const [lyricsTest, setLyricsTest] = useState<{ title: string; lyrics: string; errors: string[]; usd: number } | null>(null);
  const [orders, setOrders] = useState<{ version: number; items: Array<{ orderId: string; recipientName: string; state: string; updatedAt: string }> } | null>(null);
  const [confirm, setConfirm] = useState<{ id: string; version: number; typed: string } | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  function openVersion(v: AiConfigVersionSummary) {
    setBaseId(v.id);
    setMessage(`Edytujesz kopię wersji ${v.version}. Zmiany zapiszesz jako nową wersję — wersja ${v.version} zostaje bez zmian.`);
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    if (!baseId) return;
    let cancelled = false;
    void (async () => {
      setBusy("load");
      try {
        const { res, data } = await api<{ version?: { config: Json }; error?: string }>(`/api/admin/ai-config/${baseId}`);
        if (cancelled) return;
        if (!res.ok || !data.version) { setMessage(data.error ?? "Nie udało się wczytać wersji."); return; }
        setBase(data.version.config);
        setDraft(clone(data.version.config));
        setPreview(null);
        setErrors([]);
      } finally {
        if (!cancelled) setBusy(null);
      }
    })();
    return () => { cancelled = true; };
  }, [baseId]);

  const changed = useMemo(() => (base && draft ? diffPaths(base, draft) : []), [base, draft]);
  const baseVersion = versions.find((v) => v.id === baseId);

  async function refreshVersions() {
    const { data } = await api<{ versions?: AiConfigVersionSummary[] }>("/api/admin/ai-config");
    if (data.versions) setVersions(data.versions);
  }

  async function runPreview() {
    setBusy("preview"); setMessage(null);
    try {
      const { data } = await api<{ ok: boolean; preview?: PromptPreview; errors?: string[] }>("/api/admin/ai-config/preview", {
        method: "POST", body: JSON.stringify({ config: draft, sample }),
      });
      setErrors(data.errors ?? []);
      setPreview(data.preview ?? null);
      setMessage(data.ok ? "Konfiguracja poprawna — podgląd poniżej." : "Konfiguracja ma błędy (lista poniżej).");
    } finally { setBusy(null); }
  }

  async function runLyricsTest() {
    setBusy("lyrics"); setMessage(null); setLyricsTest(null);
    try {
      const { data } = await api<{ ok?: boolean; title?: string; lyrics?: string; errors?: string[]; usd?: number; error?: string }>("/api/admin/ai-config/test-lyrics", {
        method: "POST", body: JSON.stringify({ config: draft, sample }),
      });
      if (data.ok) setLyricsTest({ title: data.title ?? "", lyrics: data.lyrics ?? "", errors: data.errors ?? [], usd: data.usd ?? 0 });
      else { setErrors(data.errors ?? []); setMessage(data.error ?? "Test nie powiódł się."); }
    } finally { setBusy(null); }
  }

  async function save() {
    setBusy("save"); setMessage(null);
    try {
      const { res, data } = await api<{ version?: AiConfigVersionSummary; error?: string; errors?: string[] }>("/api/admin/ai-config", {
        method: "POST", body: JSON.stringify({ config: draft, note }),
      });
      if (!res.ok || !data.version) { setErrors(data.errors ?? []); setMessage(data.error ?? "Nie udało się zapisać."); return; }
      setNote("");
      await refreshVersions();
      setBaseId(data.version.id);
      setMessage(`Zapisano wersję ${data.version.version} (nieaktywna). Sprawdź podgląd i aktywuj, gdy będzie gotowa.`);
    } finally { setBusy(null); }
  }

  async function activate() {
    if (!confirm) return;
    setBusy("activate"); setMessage(null);
    try {
      const { res, data } = await api<{ ok?: boolean; error?: string; errors?: string[] }>(`/api/admin/ai-config/${confirm.id}/activate`, {
        method: "POST", body: JSON.stringify({ confirmVersion: Number(confirm.typed) }),
      });
      if (!res.ok) { setErrors(data.errors ?? []); setMessage(data.error ?? "Aktywacja nie powiodła się."); return; }
      setMessage(`Wersja ${confirm.version} jest aktywna — obowiązuje od kolejnej rozpoczętej produkcji.`);
      setConfirm(null);
      await refreshVersions();
    } finally { setBusy(null); }
  }

  async function showOrders(v: AiConfigVersionSummary) {
    const { data } = await api<{ orders?: Array<{ orderId: string; recipientName: string; state: string; updatedAt: string }>; error?: string }>(`/api/admin/ai-config/${v.id}/orders`);
    setOrders({ version: v.version, items: data.orders ?? [] });
    if (data.error) setMessage(data.error);
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
      <aside className="admin-card rounded-2xl p-4 space-y-3 self-start">
        <h2 className="text-lg font-bold">Historia wersji</h2>
        {versions.map((v) => (
          <div key={v.id} className={`rounded-xl border px-3 py-2 text-sm ${v.id === baseId ? "border-[#66102a]" : "border-[var(--line)]"}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">Wersja {v.version}</span>
              {v.status === "active" && <span className="admin-stage rounded-full px-2 py-0.5 text-xs font-bold">AKTYWNA</span>}
            </div>
            {v.note && <p className="mt-1">{v.note}</p>}
            <p className="admin-muted mt-1 text-xs">
              {new Date(v.createdAt).toLocaleString("pl-PL")} · {v.createdBy ?? "—"}
              {v.activatedAt && <> · aktywowana {new Date(v.activatedAt).toLocaleString("pl-PL")}</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => openVersion(v)} className="admin-secondary px-2 py-1 text-xs">Otwórz / edytuj kopię</button>
              {v.status !== "active" && (
                <button type="button" onClick={() => setConfirm({ id: v.id, version: v.version, typed: "" })} className="admin-primary px-2 py-1 text-xs">
                  {v.version < (active?.version ?? 0) ? "Przywróć" : "Aktywuj"}
                </button>
              )}
              <button type="button" onClick={() => showOrders(v)} className="admin-secondary px-2 py-1 text-xs">Zamówienia</button>
            </div>
          </div>
        ))}
      </aside>

      <section className="space-y-4">
        {message && <div role="status" className="admin-notice rounded-xl px-4 py-2.5 text-sm font-semibold">{message}</div>}
        {errors.length > 0 && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
            <p className="font-bold">Błędy walidacji ({errors.length}):</p>
            <ul className="list-disc pl-5">{errors.slice(0, 30).map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}

        {confirm && (
          <div className="admin-card rounded-2xl border-2 border-[#66102a] p-4 text-sm">
            <p className="font-bold">Aktywować wersję {confirm.version}?</p>
            <p className="mt-1">Wszystkie nowe produkcje użyją jej od razu. Zamówienia w toku zostają przy swojej wersji. Konfiguracja zostanie ponownie sprawdzona przed przełączeniem.</p>
            <label className="mt-2 block">Wpisz numer wersji, aby potwierdzić:
              <input value={confirm.typed} onChange={(e) => setConfirm({ ...confirm, typed: e.target.value })} className="admin-field ml-2 w-20 px-2 py-1" inputMode="numeric" />
            </label>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={confirm.typed !== String(confirm.version) || busy === "activate"} onClick={activate} className="admin-primary px-3 py-1.5">Aktywuj</button>
              <button type="button" onClick={() => setConfirm(null)} className="admin-secondary px-3 py-1.5">Anuluj</button>
            </div>
          </div>
        )}

        {orders && (
          <div className="admin-card rounded-2xl p-4 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Zamówienia z wersji {orders.version} ({orders.items.length})</h3>
              <button type="button" onClick={() => setOrders(null)} className="admin-secondary px-2 py-1 text-xs">Zamknij</button>
            </div>
            <ul className="mt-2 space-y-1">
              {orders.items.map((o) => (
                <li key={o.orderId}>{o.recipientName} · {o.state} · {new Date(o.updatedAt).toLocaleString("pl-PL")} · <span className="admin-muted">{o.orderId.slice(0, 8)}</span></li>
              ))}
              {orders.items.length === 0 && <li className="admin-muted">Brak zamówień.</li>}
            </ul>
          </div>
        )}

        <div ref={editorRef} className="admin-card rounded-2xl p-4 scroll-mt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">
              Edycja {baseVersion ? `(na bazie wersji ${baseVersion.version})` : ""}
            </h2>
            <span className="admin-muted text-sm">Zmienione pola: {changed.length}</span>
          </div>
          {changed.length > 0 && (
            <p className="admin-muted mt-1 text-xs break-words">{changed.slice(0, 12).join(", ")}{changed.length > 12 ? "…" : ""}</p>
          )}
          <p className="admin-muted mt-2 text-xs">
            Fragmenty w nawiasach {"{{…}}"} to dane zamówienia wstawiane automatycznie — nie usuwaj ich (walidacja to sprawdza).
          </p>
          {busy === "load" && <p className="mt-3 text-sm">Wczytywanie…</p>}
          {draft && <Field name="config" path={[]} value={draft} onChange={(path, v) => setDraft((d) => (d ? setAt(d, path, v) : d))} />}
        </div>

        <div className="admin-card rounded-2xl p-4 space-y-3 text-sm">
          <h2 className="text-lg font-bold">Podgląd i test</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["recipientName", "sender", "hobbies"] as const).map((k) => (
              <label key={k} className="block">{{ recipientName: "Imię", sender: "Dedykacja", hobbies: "Szczegóły" }[k]}
                <input value={String(sample[k] ?? "")} onChange={(e) => setSample({ ...sample, [k]: e.target.value })} className="admin-field w-full px-2 py-1" />
              </label>
            ))}
            <label className="block">Wiek
              <input type="number" value={Number(sample.age ?? 0) || ""} onChange={(e) => setSample({ ...sample, age: e.target.value ? Number(e.target.value) : null })} className="admin-field w-full px-2 py-1" />
            </label>
            <label className="block">Dla kogo
              <select value={String(sample.recipientType)} onChange={(e) => setSample({ ...sample, recipientType: e.target.value })} className="admin-field w-full px-2 py-1">
                {["partnerka", "partner", "mama", "tata", "babcia", "dziadek", "przyjaciolka", "przyjaciel"].map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label className="block">Okazja
              <select value={String(sample.occasion)} onChange={(e) => setSample({ ...sample, occasion: e.target.value })} className="admin-field w-full px-2 py-1">
                <option value="urodziny">urodziny</option><option value="imieniny">imieniny</option><option value="brak">bez okazji</option>
              </select>
            </label>
            <label className="block">Wykonawcy
              <select value={String(sample.performers)} onChange={(e) => setSample({ ...sample, performers: e.target.value })} className="admin-field w-full px-2 py-1">
                <option value="none">bez postaci</option><option value="solo">solista</option><option value="duet">duet</option><option value="orchestra">orkiestra</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!draft || Boolean(busy)} onClick={runPreview} className="admin-secondary px-3 py-2">Sprawdź i pokaż prompty</button>
            <button type="button" disabled={!draft || Boolean(busy)} onClick={runLyricsTest} className="admin-secondary px-3 py-2">
              {busy === "lyrics" ? "Generuję…" : "Testuj tekst piosenki (~$0,02)"}
            </button>
          </div>
          {lyricsTest && (
            <div className="rounded-xl border border-[var(--line)] p-3">
              <p className="font-bold">{lyricsTest.title} <span className="admin-muted font-normal">· koszt ${lyricsTest.usd.toFixed(3)}</span></p>
              {lyricsTest.errors.length > 0 && <p className="text-amber-900">Uwagi walidacji: {lyricsTest.errors.join(" ")}</p>}
              <pre className="mt-2 whitespace-pre-wrap text-xs">{lyricsTest.lyrics}</pre>
            </div>
          )}
          {preview && (
            <div className="space-y-2">
              {Object.entries({
                "Tekst — prompt systemowy": preview.lyricsSystem, "Tekst — dane zamówienia": preview.lyricsMessage,
                "Styl muzyki": preview.musicStyle, "Wykluczenia muzyki": preview.musicExclude,
                "Grafika 16:9": preview.graphic16x9, "Grafika 9:16": preview.graphic9x16, "Dedykacja / kontrola": preview.cardCheck,
                "Animacja 16:9": preview.animation16x9, "Animacja 9:16": preview.animation9x16,
                ...Object.fromEntries(Object.entries(preview.scenes).map(([role, p]) => [`Scena: ${role}`, p])),
              }).map(([title, textValue]) => (
                <details key={title} className="rounded-lg border border-[var(--line)] px-3 py-2">
                  <summary className="cursor-pointer font-semibold">{title}</summary>
                  <pre className="mt-2 whitespace-pre-wrap text-xs">{textValue}</pre>
                </details>
              ))}
            </div>
          )}
        </div>

        <div className="admin-card rounded-2xl p-4 text-sm space-y-2">
          <h2 className="text-lg font-bold">Zapisz jako nową wersję</h2>
          <p className="admin-muted">Zapis tworzy nową, nieaktywną wersję. Produkcja zacznie jej używać dopiero po aktywacji.</p>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Co zmieniasz? (np. mocniejszy refren, nowy model obrazów)" className="admin-field w-full px-3 py-2" />
          <button type="button" disabled={!draft || changed.length === 0 || note.trim().length < 3 || Boolean(busy)} onClick={save} className="admin-primary px-4 py-2">
            {busy === "save" ? "Zapisuję…" : `Zapisz nową wersję (${changed.length} zmian)`}
          </button>
        </div>
      </section>
    </div>
  );
}
