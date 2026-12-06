"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import { ENSEMBLES } from "@/lib/ensembles";
import { ENSEMBLE_MOTIFS, SONG_BAND } from "@/types/order";

const fieldClass = "admin-field w-full px-3 py-2 text-sm";
const labelClass = "block text-sm font-semibold mb-1";

/** Bands that make sense outside Christmas (Santa and the Three Kings stay in the gift form). */
const BANDS = ENSEMBLE_MOTIFS.filter((m) => !ENSEMBLES[m].christmas);

/**
 * A song without wishes (e.g. a highlander song with a women's choir), credited to the band
 * "Sto Lat Ci". After the lyrics and the music production stops: the admin listens to it in the
 * list below and approves it (or asks for new lyrics or music) before the card and the film.
 */
export function AdminCreateSongForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "song",
          title: text("title"),
          theme: text("theme"),
          voice: text("voice"),
          mood: text("mood"),
          performers: text("performers"),
          publish: data.get("publish") === "on",
          prompts: {
            music: text("promptMusic"),
            lyrics: text("promptLyrics"),
            graphic: text("promptGraphic"),
            animation: text("promptAnimation"),
          },
        }),
      });
      if (redirectIfSessionExpired(res)) return;
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(body.error || "Nie udało się utworzyć piosenki.");
        return;
      }
      setCreated(text("title"));
      form.reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="song-title" className={labelClass}>Tytuł piosenki *</label>
          <input id="song-title" name="title" required minLength={2} maxLength={80} className={fieldClass} placeholder="np. Hej, na hali" />
        </div>
        <div>
          <label htmlFor="song-voice" className={labelClass}>Kto śpiewa</label>
          <select id="song-voice" name="voice" defaultValue="female" className={fieldClass}>
            <option value="female">Kobiety / kobieta</option>
            <option value="male">Mężczyźni / mężczyzna</option>
            <option value="duet">Duet</option>
          </select>
        </div>
        <div>
          <label htmlFor="song-mood" className={labelClass}>Nastrój</label>
          <select id="song-mood" name="mood" defaultValue="wesola" className={fieldClass}>
            <option value="wesola">Wesoła</option>
            <option value="zabawna">Zabawna</option>
            <option value="wzruszajaca">Wzruszająca</option>
            <option value="uroczysta">Uroczysta</option>
          </select>
        </div>
        <div>
          <label htmlFor="song-performers" className={labelClass}>Na karcie</label>
          <select id="song-performers" name="performers" defaultValue="none" className={fieldClass}>
            <option value="none">Bez postaci</option>
            <option value="solo">Solista / solistka</option>
            <option value="duet">Duet</option>
            <option value="orchestra">Solista z zespołem</option>
            {BANDS.map((band) => (
              <option key={band} value={band}>{ENSEMBLES[band].label}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="song-theme" className={labelClass}>O czym jest piosenka *</label>
          <input id="song-theme" name="theme" required minLength={5} maxLength={800} className={fieldClass} placeholder="np. o powrocie z owcami z hali na jesień, tęsknota za górami" />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label htmlFor="song-music" className={labelClass}>Styl muzyki *</label>
          <textarea id="song-music" name="promptMusic" required minLength={5} maxLength={600} rows={2} className={fieldClass} placeholder="np. góralska pieśń, kobiecy chór góralski, skrzypce i basy, podhalańska nuta" />
          <p className="admin-muted mt-0.5 text-xs">Gatunek, wokal, instrumenty. Może być po polsku.</p>
        </div>
      </div>

      <details className="rounded-xl border border-[var(--line)] px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold">Tekst, grafika i animacja (opcjonalnie)</summary>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label htmlFor="song-lyrics" className={labelClass}>Wskazówki do tekstu</label>
            <textarea id="song-lyrics" name="promptLyrics" rows={3} maxLength={800} className={fieldClass} placeholder="np. gwarą podhalańską, refren „hej, hej”" />
          </div>
          <div>
            <label htmlFor="song-graphic" className={labelClass}>Grafika</label>
            <textarea id="song-graphic" name="promptGraphic" rows={3} maxLength={800} className={fieldClass} placeholder="puste = scena z tematu piosenki" />
          </div>
          <div>
            <label htmlFor="song-animation" className={labelClass}>Animacja</label>
            <textarea id="song-animation" name="promptAnimation" rows={3} maxLength={500} className={fieldClass} placeholder="np. mgła płynie nad halą, chór lekko się kołysze" />
          </div>
        </div>
      </details>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="publish" defaultChecked className="h-4 w-4 accent-[#66102a]" />
        Opublikuj na YouTube (film i Short z komentarzem)
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="admin-primary px-4 py-2 text-sm">
          {busy ? "Tworzę…" : "Napisz tekst i piosenkę"}
        </button>
        {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        {created && (
          <p role="status" className="text-sm font-semibold text-emerald-800">
            „{created}” powstaje. Za kilka minut tekst i piosenka czekają na zatwierdzenie na liście poniżej ({SONG_BAND}).
          </p>
        )}
      </div>
    </form>
  );
}
