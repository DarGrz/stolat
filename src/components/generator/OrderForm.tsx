"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { CakeIcon, GiftIcon, HeartIcon, EllipsisHorizontalIcon, MusicalNoteIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { formatPricePln } from "@/lib/config";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";

const occasions = [
  { label: "Urodziny", Icon: CakeIcon },
  { label: "Rocznica", Icon: HeartIcon },
  { label: "Ślub", Icon: SparklesIcon },
  { label: "Inna okazja", Icon: EllipsisHorizontalIcon },
] as const;

export function OrderForm() {
  const [occasion, setOccasion] = useState<string>("Urodziny");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [sender, setSender] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const custom = occasion === "Inna okazja" ? String(data.get("customOccasion")).trim() : occasion;
    const occasionType = occasion === "Urodziny" ? "urodziny" : custom.toLowerCase() === "imieniny" ? "imieniny" : "custom";
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasionType, customOccasion: occasionType === "custom" ? custom : undefined,
          recipientName: name, hobbies: notes, senderName: sender || undefined,
          age: data.get("age") ? Number(data.get("age")) : null,
          mood: data.get("mood"), musicStyle: "biesiadna", email: data.get("email"),
          acceptTerms: data.has("terms"), acceptImmediateDelivery: data.has("terms"),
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
    <fieldset><legend>1. Wybierz okazję:</legend><div className="occasions">
      {occasions.map(({label, Icon}) => <label key={label}>
        <input className="sr-only" type="radio" name="occasion" checked={occasion === label} onChange={() => setOccasion(label)} />
        <span><Icon />{label}</span>
      </label>)}
    </div></fieldset>
    {occasion === "Inna okazja" && <label>Nazwa okazji *
      <input name="customOccasion" placeholder="Np. imieniny, emerytura" required minLength={2} maxLength={100} />
    </label>}
    <label>2. Dla kogo? *
      <input name="recipientName" required minLength={2} maxLength={60} value={name} onChange={e => setName(capitalizeName(e.target.value))} autoCapitalize="words" placeholder="Wpisz imię, np. Anna" />
    </label>
    <label>3. Kilka słów o tej osobie *
      <span className="notes"><textarea required name="hobbies" maxLength={400} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Np. pasje, cechy, wspólne wspomnienia, za co ją cenisz…" /><small>{notes.length} / 400</small></span>
    </label>
    <label>4. Twój adres e-mail *
      <input type="email" name="email" autoComplete="email" required maxLength={160} placeholder="Tu wyślemy link do teledysku" />
    </label>
    <details><summary>Opcje dodatkowe</summary>
      <label>Wiek<input name="age" type="number" min={1} max={120} /></label>
      <label>Charakter utworu<select name="mood" defaultValue="wesola"><option value="wesola">Wesoła</option><option value="zabawna">Zabawna</option><option value="wzruszajaca">Wzruszająca</option><option value="uroczysta">Uroczysta</option></select></label>
      <label>Dedykacja<input maxLength={80} value={sender} onChange={e => setSender(capitalizeFirst(e.target.value))} placeholder="Np. Od całej rodziny" /></label>
    </details>
    <label className="consent"><input type="checkbox" name="terms" required /><span>Akceptuję <Link href="/regulamin">regulamin</Link> i <Link href="/polityka-prywatnosci">politykę prywatności</Link>. Proszę o rozpoczęcie realizacji od razu po płatności i przyjmuję do wiadomości utratę prawa odstąpienia po spełnieniu świadczenia. Zgadzam się na publikację teledysku z imieniem, bez nazwiska, na YouTube StoLatCi.pl oraz fragmentów na Instagramie i Facebooku. *</span></label>
    {error && <p role="alert">{error}</p>}
    <button className="wine-button" disabled={busy}><MusicalNoteIcon />{busy ? "Przekierowanie do płatności…" : `Stwórz piosenkę za ${formatPricePln()}`}</button>
  </form>;
}
