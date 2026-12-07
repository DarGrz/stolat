"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { RECIPIENT_TYPES } from "@/types/order";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";

const RECIPIENT_LABELS: Record<(typeof RECIPIENT_TYPES)[number], string> = {
  zona: "Żona",
  maz: "Mąż",
  partnerka: "Partnerka",
  partner: "Partner",
  mama: "Mama",
  tata: "Tata",
  babcia: "Babcia",
  dziadek: "Dziadek",
  przyjaciolka: "Przyjaciółka",
  przyjaciel: "Przyjaciel",
  corka: "Córka",
  syn: "Syn",
  siostra: "Siostra",
  brat: "Brat",
};

const PROMPT_FIELDS = [
  {
    name: "promptGraphic", label: "Grafika", max: 800,
    placeholder: "np. piękna brunetka w czerwonej sukience, nocny Paryż, złote światła",
    hint: "Scena, postacie, styl. Ma pierwszeństwo przed domyślnymi dekoracjami.",
  },
  {
    name: "promptAnimation", label: "Animacja", max: 500,
    placeholder: "np. kobieta delikatnie się uśmiecha i odwraca głowę, wiatr porusza sukienką",
    hint: "Co ma się ruszać w klipie. Napisy zostają nieruchome.",
  },
  {
    name: "promptMusic", label: "Styl muzyki", max: 600,
    placeholder: "np. energetyczny rock, przesterowane gitary, mocna perkusja",
    hint: "Zastępuje dobrany gatunek. Płeć wokalu wynika z „Dla kogo” i wykonawców.",
  },
  {
    name: "promptLyrics", label: "Wskazówki do tekstu", max: 800,
    placeholder: "np. żartobliwie o tym, że ciągle się spóźnia i kocha kawę",
    hint: "Treść i klimat. Struktura zwrotek i refrenów zostaje.",
  },
] as const;

const fieldClass = "admin-field w-full px-3 py-2 text-sm";
const labelClass = "block text-sm font-semibold mb-1";

export function AdminCreateOrderForm({ adminEmail }: { adminEmail: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ name: string; url: string } | null>(null);
  const [occasion, setOccasion] = useState("urodziny");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const age = text("age");
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: text("recipientName"),
          recipientType: text("recipientType") || undefined,
          senderName: text("senderName"),
          occasionType: occasion,
          customOccasion: occasion === "custom" ? text("customOccasion") : undefined,
          age: age ? Number(age) : null,
          hobbies: text("hobbies"),
          mood: text("mood"),
          performers: text("performers"),
          email: text("email"),
          publish: data.get("publish") === "on",
          subscribeButton: data.get("subscribeButton") === "on",
          prompts: {
            graphic: text("promptGraphic"),
            animation: text("promptAnimation"),
            music: text("promptMusic"),
            lyrics: text("promptLyrics"),
          },
        }),
      });
      if (redirectIfSessionExpired(res)) return;
      const body = (await res.json().catch(() => ({}))) as { error?: string; orderUrl?: string; order?: { recipientName: string } };
      if (!res.ok || !body.orderUrl) {
        setError(body.error || "Nie udało się utworzyć filmu.");
        return;
      }
      setCreated({ name: body.order?.recipientName ?? text("recipientName"), url: body.orderUrl });
      form.reset();
      setOccasion("urodziny");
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
          <label htmlFor="adm-name" className={labelClass}>Imię solenizanta *</label>
          <input id="adm-name" name="recipientName" required minLength={2} maxLength={60} autoCapitalize="words" className={fieldClass} placeholder="np. Marek" />
        </div>
        <div>
          <label htmlFor="adm-type" className={labelClass}>Dla kogo</label>
          <select id="adm-type" name="recipientType" defaultValue="" className={fieldClass}>
            <option value="">Automatycznie z imienia</option>
            {RECIPIENT_TYPES.map((type) => (
              <option key={type} value={type}>{RECIPIENT_LABELS[type]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="adm-sender" className={labelClass}>Dedykacja</label>
          <input id="adm-sender" name="senderName" maxLength={80} autoCapitalize="sentences" className={fieldClass} placeholder="np. Od całej rodziny" />
        </div>
        <div>
          <label htmlFor="adm-occasion" className={labelClass}>Okazja</label>
          <select id="adm-occasion" value={occasion} onChange={(e) => setOccasion(e.target.value)} className={fieldClass}>
            <option value="urodziny">Urodziny</option>
            <option value="imieniny">Imieniny</option>
            <option value="custom">Inna okazja / bez okazji</option>
          </select>
        </div>
        {occasion === "custom" ? (
          <div>
            <label htmlFor="adm-custom" className={labelClass}>Nazwa okazji</label>
            <input id="adm-custom" name="customOccasion" maxLength={100} className={fieldClass} placeholder="puste = bez okazji" />
          </div>
        ) : (
          <div>
            <label htmlFor="adm-age" className={labelClass}>Wiek</label>
            <input id="adm-age" name="age" type="number" min={1} max={120} className={fieldClass} placeholder="opcjonalnie" />
          </div>
        )}
        <div>
          <label htmlFor="adm-mood" className={labelClass}>Nastrój</label>
          <select id="adm-mood" name="mood" defaultValue="wesola" className={fieldClass}>
            <option value="wesola">Wesoła</option>
            <option value="zabawna">Zabawna</option>
            <option value="wzruszajaca">Wzruszająca</option>
            <option value="uroczysta">Uroczysta</option>
          </select>
        </div>
        <div>
          <label htmlFor="adm-performers" className={labelClass}>Wykonawcy na kartce</label>
          <select id="adm-performers" name="performers" defaultValue="none" className={fieldClass}>
            <option value="none">Bez postaci (domyślnie)</option>
            <option value="random">Jedna osoba płci przeciwnej</option>
            <option value="solo">Solista</option>
            <option value="duet">Duet</option>
            <option value="orchestra">Solista z orkiestrą</option>
          </select>
        </div>
        <div>
          <label htmlFor="adm-email" className={labelClass}>E-mail z gotowym filmem</label>
          <input id="adm-email" name="email" type="email" maxLength={160} className={fieldClass} placeholder={adminEmail} />
        </div>
        <div className="sm:col-span-2 lg:col-span-1">
          <label htmlFor="adm-hobbies" className={labelClass}>Szczegóły do tekstu</label>
          <input id="adm-hobbies" name="hobbies" maxLength={400} className={fieldClass} placeholder="pasje, wspomnienia…" />
        </div>
      </div>

      <details className="rounded-xl border border-[var(--line)] px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold">Własne prompty (opcjonalnie)</summary>
        <p className="admin-muted mt-2 text-sm">
          Puste pole = domyślny prompt. Imię, dedykacja, układ napisów i start piosenki od refrenu są pilnowane zawsze.
        </p>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {PROMPT_FIELDS.map((field) => (
            <div key={field.name}>
              <label htmlFor={`adm-${field.name}`} className={labelClass}>{field.label}</label>
              <textarea
                id={`adm-${field.name}`}
                name={field.name}
                rows={3}
                maxLength={field.max}
                className={fieldClass}
                placeholder={field.placeholder}
              />
              <p className="admin-muted mt-0.5 text-xs">{field.hint}</p>
            </div>
          ))}
        </div>
      </details>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="publish" defaultChecked className="h-4 w-4 accent-[#66102a]" />
        Opublikuj na YouTube i Facebooku (bez zaznaczenia film trafia tylko na stronę zamówienia i e-mail)
      </label>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="subscribeButton" className="h-4 w-4 accent-[#66102a]" />
        Animowany przycisk „Subskrybuj” w filmie 16:9 (1.–4. sekunda) — film trafia wtedy na YouTube, ale nie na Facebooka
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className="admin-primary px-4 py-2 text-sm">
          {busy ? "Tworzę…" : "Wygeneruj film bez płatności"}
        </button>
        {error && <p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
        {created && (
          <p role="status" className="text-sm font-semibold text-emerald-800">
            Produkcja dla {created.name} ruszyła.{" "}
            <a href={created.url} target="_blank" rel="noreferrer" className="admin-accent underline">
              Strona zamówienia ↗
            </a>
          </p>
        )}
      </div>
    </form>
  );
}
