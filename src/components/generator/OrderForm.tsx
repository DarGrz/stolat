"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CakeIcon, GiftIcon, EllipsisHorizontalIcon, MusicalNoteIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { FACEBOOK_CONSENT_VERSION, formatPricePln } from "@/lib/config";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";

const occasions = [
  { label: "Urodziny", Icon: CakeIcon },
  { label: "Imieniny", Icon: GiftIcon },
  { label: "Ślub", Icon: SparklesIcon },
  { label: "Inna okazja", Icon: EllipsisHorizontalIcon },
  { label: "Bez okazji", Icon: MusicalNoteIcon },
] as const;

export function OrderForm() {
  const [occasion, setOccasion] = useState<string>("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [sender, setSender] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const custom = occasion === "Inna okazja" ? String(data.get("customOccasion") ?? "").trim() : occasion === "Bez okazji" ? "" : occasion;
    const occasionType = occasion === "Urodziny" ? "urodziny" : custom.toLowerCase() === "imieniny" ? "imieniny" : "custom";
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasionType, customOccasion: occasionType === "custom" ? custom || undefined : undefined,
          recipientName: name, hobbies: notes.trim() || undefined, senderName: sender.trim() || undefined,
          age: data.get("age") ? Number(data.get("age")) : null,
          mood: data.get("mood"), musicStyle: "biesiadna", email: data.get("email"),
          acceptTerms: data.has("terms"), acceptImmediateDelivery: data.has("terms"),
          facebookConsentVersion: data.has("terms") ? FACEBOOK_CONSENT_VERSION : undefined,
          allowPublicDistribution: data.has("terms"), wantsInvoice: false,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.checkoutUrl) {
        setError(result.error || "Nie udało się rozpocząć płatności. Spróbuj ponownie.");
        setBusy(false);
        return;
      }
      window.location.assign(result.checkoutUrl);
    } catch {
      setError("Błąd połączenia. Spróbuj ponownie za chwilę.");
      setBusy(false);
    }
  }

  return <form className="song-form" id="zamow" onSubmit={submit}>
    <h2><GiftIcon /> Zamów swoją piosenkę</h2>
    <fieldset><legend>1. Wybierz okazję (opcjonalnie):</legend><div className="occasions">
      {occasions.map(({label, Icon}) => <label key={label}>
        <input className="sr-only" type="radio" name="occasion" checked={occasion === label} onChange={() => setOccasion(label)} />
        <span><Icon />{label}</span>
      </label>)}
    </div><small className="font-normal">Bez wyboru przygotujemy uniwersalne muzyczne życzenia.</small></fieldset>
    {occasion === "Inna okazja" && <label>Nazwa okazji (opcjonalnie)
      <input name="customOccasion" list="inne-okazje" placeholder="Np. rocznica, przejście na emeryturę" minLength={2} maxLength={100} />
      <datalist id="inne-okazje"><option value="Rocznica" /></datalist>
    </label>}
    <label>2. Dla kogo? *
      <input name="recipientName" required minLength={2} maxLength={60} value={name} onChange={e => setName(capitalizeName(e.target.value))} autoCapitalize="words" placeholder="Wpisz imię, np. Anna" />
    </label>
    <label>3. Dedykacja: od kogo? (opcjonalnie)
      <input name="senderName" maxLength={80} value={sender} onChange={e => setSender(capitalizeFirst(e.target.value))} placeholder="Np. Od Pawła lub Od całej rodziny" aria-describedby="sender-hint" />
      <small id="sender-hint" className="font-normal">Ten podpis pojawi się na kartce i w teledysku.</small>
    </label>
    <label>4. Twój adres e-mail *
      <input type="email" name="email" autoComplete="email" required maxLength={160} placeholder="Tu wyślemy link do teledysku" />
    </label>
    <details><summary>Opcje dodatkowe</summary>
      <label>Kilka słów o tej osobie (opcjonalnie)
        <span className="notes"><textarea name="hobbies" maxLength={400} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Np. pasje, cechy, wspólne wspomnienia, za co ją cenisz…" /><small>{notes.length} / 400</small></span>
      </label>
      <label>Wiek<input name="age" type="number" min={1} max={120} /></label>
      <label>Charakter utworu<select name="mood" defaultValue="wesola"><option value="wesola">Wesoła</option><option value="zabawna">Zabawna</option><option value="wzruszajaca">Wzruszająca</option><option value="uroczysta">Uroczysta</option></select></label>
    </details>
    <label className="consent"><input type="checkbox" name="terms" required /><span>Akceptuję <Link href="/regulamin">regulamin</Link> i <Link href="/polityka-prywatnosci">politykę prywatności</Link>. Proszę o rozpoczęcie realizacji od razu po płatności i przyjmuję do wiadomości utratę prawa odstąpienia po spełnieniu świadczenia. Zgadzam się na publiczną publikację teledysku na YouTube i Facebooku StoLatCi.pl oraz jego fragmentów na YouTube, Instagramie i Facebooku. W filmie mogą pojawić się imię, dedykacja i inne informacje wpisane w formularzu. Nie podawaj nazwisk, danych kontaktowych ani danych wrażliwych. *</span></label>
    {error && <p role="alert">{error}</p>}
    <button className="wine-button" disabled={busy}><MusicalNoteIcon />{busy ? "Przekierowanie do płatności…" : `Stwórz piosenkę za ${formatPricePln()}`}</button>
  </form>;
}
