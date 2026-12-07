"use client";

import { useState, type FormEvent } from "react";
import { genderOf, lookupName } from "@/lib/names";
import { RECIPIENT_TYPES, type OrderRecord, type RecipientType } from "@/types/order";

const RECIPIENT_LABELS: Record<RecipientType, string> = {
  mama: "Mama", tata: "Tata", zona: "Żona", maz: "Mąż", partnerka: "Partnerka", partner: "Partner",
  babcia: "Babcia", dziadek: "Dziadek", przyjaciolka: "Przyjaciółka / inna kobieta", przyjaciel: "Przyjaciel / inny mężczyzna",
  corka: "Córka", syn: "Syn", siostra: "Siostra", brat: "Brat",
};

/**
 * Corrects an order and produces the whole film again. The customer gets the new film by
 * e-mail with an apology; the old YouTube films are hidden.
 */
export function RedoOrderForm({ order, onDone }: {
  order: OrderRecord;
  onDone: (order: OrderRecord | undefined, message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [occasionType, setOccasionType] = useState(order.occasionType);
  const [customOccasion, setCustomOccasion] = useState(order.customOccasion ?? "");
  const [recipientType, setRecipientType] = useState<RecipientType | "">(order.recipientType ?? "");
  const [name, setName] = useState(order.recipientName);
  const [age, setAge] = useState(order.age ? String(order.age) : "");
  const [sender, setSender] = useState(order.senderName ?? "");
  const [hobbies, setHobbies] = useState(order.hobbies ?? "");
  const [mood, setMood] = useState(order.mood ?? "wesola");
  const [email, setEmail] = useState(order.email);
  const known = recipientType && name.trim().length >= 2 ? lookupName(name, genderOf(recipientType)) : null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm(`Zrobić film dla „${known?.nominative ?? name.trim()}” od nowa i wysłać go na ${email.trim()}? Stary film na YouTube zostanie ukryty.`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "redo",
          data: {
            occasionType, customOccasion: occasionType === "custom" ? customOccasion : undefined,
            recipientType, recipientName: name, senderName: sender, age: age ? Number(age) : null,
            hobbies, mood, email,
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; order?: OrderRecord; warnings?: string[] };
      if (!res.ok) {
        setError(data.error || "Nie udało się zlecić poprawki.");
        return;
      }
      setOpen(false);
      onDone(data.order, [`Film dla ${data.order?.recipientName ?? name} powstaje od nowa — po zakończeniu klient dostanie e-mail z nową wersją.`, ...(data.warnings ?? [])].join(" "));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return <button type="button" disabled={order.paymentStatus !== "paid"} onClick={() => setOpen(true)} className="admin-accent mt-1.5 block text-left underline">
      Popraw dane i wyślij ponownie
    </button>;
  }

  const field = "admin-field mt-0.5 w-full px-2 py-1.5 text-sm";
  return <form onSubmit={submit} className="mt-2 grid w-72 gap-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs font-semibold">
    <label>Okazja
      <select className={field} value={occasionType} onChange={(e) => setOccasionType(e.target.value as OrderRecord["occasionType"])}>
        <option value="urodziny">Urodziny</option>
        <option value="imieniny">Imieniny</option>
        <option value="custom">Inna / bez okazji</option>
      </select>
    </label>
    {occasionType === "custom" && <label>Nazwa okazji (puste = bez okazji)
      <input className={field} value={customOccasion} maxLength={100} onChange={(e) => setCustomOccasion(e.target.value)} />
    </label>}
    <label>Dla kogo
      <select className={field} required value={recipientType} onChange={(e) => setRecipientType(e.target.value as RecipientType)}>
        <option value="" disabled>Wybierz…</option>
        {RECIPIENT_TYPES.map((t) => <option key={t} value={t}>{RECIPIENT_LABELS[t]}</option>)}
      </select>
    </label>
    <label>Imię
      <input className={field} required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <span className="mt-0.5 block font-normal">
        {known ? <>Kartka: „dla {known.genitive}” · piosenka: „{known.vocative}”</> : recipientType ? "Imię spoza słownika — odmieni je AI." : ""}
      </span>
    </label>
    <label>Wiek
      <input className={field} type="number" min={1} max={120} value={age} onChange={(e) => setAge(e.target.value)} />
    </label>
    <label>Od kogo
      <input className={field} maxLength={80} value={sender} onChange={(e) => setSender(e.target.value)} />
    </label>
    <label>Kilka słów o osobie
      <textarea className={field} maxLength={400} rows={3} value={hobbies} onChange={(e) => setHobbies(e.target.value)} />
    </label>
    <label>Charakter
      <select className={field} value={mood} onChange={(e) => setMood(e.target.value as OrderRecord["mood"])}>
        <option value="wesola">Wesoła</option>
        <option value="zabawna">Zabawna</option>
        <option value="wzruszajaca">Wzruszająca</option>
        <option value="uroczysta">Uroczysta</option>
      </select>
    </label>
    <label>E-mail klienta
      <input className={field} type="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)} />
    </label>
    <p className="font-normal">
      Powstanie nowy tekst, muzyka i film, bez naszej reklamy i bez przycisku „Subskrybuj”. Stary film na YouTube zostanie ukryty, a klient dostanie e-mail: „Czasem zdarza się, że coś pójdzie nie tak, dlatego przesyłamy Ci nową, poprawioną wersję piosenki”.
    </p>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    <div className="flex gap-2">
      <button className="admin-primary px-3 py-1.5 text-sm" disabled={busy}>{busy ? "Zlecanie…" : "Zrób od nowa i wyślij"}</button>
      <button type="button" className="underline" onClick={() => setOpen(false)}>Anuluj</button>
    </div>
  </form>;
}
