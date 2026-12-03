"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeftIcon, CakeIcon, CalendarDaysIcon, GiftIcon, EllipsisHorizontalIcon, HandRaisedIcon, HeartIcon, MusicalNoteIcon, SparklesIcon, StarIcon, UserIcon } from "@heroicons/react/24/outline";
import { FACEBOOK_CONSENT_VERSION, formatPricePln } from "@/lib/config";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { genderOf, lookupName } from "@/lib/names";
import { readConsent } from "@/lib/consent";
import type { OrderMotif, RecipientType } from "@/types/order";

const occasions = [
  { label: "Urodziny", Icon: CakeIcon },
  { label: "Imieniny", Icon: GiftIcon },
  { label: "Rocznica", Icon: CalendarDaysIcon },
  { label: "Święta", Icon: StarIcon },
  { label: "Walentynki", Icon: HeartIcon },
  { label: "Na przeprosiny", Icon: HandRaisedIcon },
  { label: "Inna okazja", Icon: EllipsisHorizontalIcon },
  { label: "Bez okazji", Icon: MusicalNoteIcon },
] as const;

/** Shown after "Inna okazja": one tap picks it, or the customer types their own. */
const otherOccasions = [
  "Ślub", "Zaręczyny", "Dzień Matki", "Dzień Ojca", "Dzień Babci", "Dzień Dziadka",
  "Dzień Kobiet", "Emerytura", "Awans", "Nowa praca", "Powrót do zdrowia", "Podziękowanie",
];

const recipients: Array<{ type: RecipientType; label: string; hint?: string }> = [
  { type: "mama", label: "Mama" },
  { type: "tata", label: "Tata" },
  { type: "partnerka", label: "Żona / partnerka" },
  { type: "partner", label: "Mąż / partner" },
  { type: "babcia", label: "Babcia" },
  { type: "dziadek", label: "Dziadek" },
  { type: "przyjaciolka", label: "Przyjaciółka", hint: "lub inna bliska kobieta" },
  { type: "przyjaciel", label: "Przyjaciel", hint: "lub inny bliski mężczyzna" },
];

const moods = [
  { value: "wesola", label: "Wesoła" },
  { value: "zabawna", label: "Zabawna" },
  { value: "wzruszajaca", label: "Wzruszająca" },
  { value: "uroczysta", label: "Uroczysta" },
] as const;

/** What the card and film show; the person motifs also choose the singer's voice. */
const motifs: Array<{ value: OrderMotif; label: string; Icon: typeof CakeIcon; wide?: boolean }> = [
  { value: "tort", label: "Tort", Icon: CakeIcon },
  { value: "balony", label: "Balony", Icon: SparklesIcon },
  { value: "niespodzianka", label: "Niespodzianka", Icon: GiftIcon, wide: true },
  { value: "mezczyzna", label: "Przystojny mężczyzna", Icon: UserIcon },
  { value: "kobieta", label: "Piękna kobieta", Icon: HeartIcon },
];

const STEPS = ["Okazja", "Dla kogo", "Imię", "Dedykacja", "Charakter", "Motyw", "Podsumowanie"];
const SUMMARY = STEPS.length - 1;

export function OrderForm() {
  const [step, setStep] = useState(0);
  /** Slide direction of the current step; empty before the first move (no animation on load). */
  const [dir, setDir] = useState<"" | "from-left" | "from-right">("");
  /** Editing from the summary: the next step goes back to it. */
  const [editing, setEditing] = useState(false);
  const [occasion, setOccasion] = useState("");
  const [customOccasion, setCustomOccasion] = useState("");
  const [recipientType, setRecipientType] = useState<RecipientType | "">("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [sender, setSender] = useState("");
  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState("");
  const [motif, setMotif] = useState<OrderMotif | "">("");
  const [email, setEmail] = useState("");
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const female = recipientType ? genderOf(recipientType) === "female" : false;
  const known = recipientType && name.trim().length >= 2 ? lookupName(name, genderOf(recipientType)) : null;
  const shownName = known?.nominative ?? name.trim();

  // Keep the top of the form in view when a step changes (not on the first render).
  useEffect(() => {
    if (!dir) return;
    const top = formRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step, dir]);

  function go(to: number) {
    setDir(to < step ? "from-left" : "from-right");
    setStep(to);
    setError("");
  }
  const next = () => {
    if (editing) {
      setEditing(false);
      go(SUMMARY);
    } else go(step + 1);
  };
  const edit = (to: number) => {
    setEditing(true);
    go(to);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < SUMMARY) {
      // "Ali", "krzyska" → the name as it is written ("Ala", "Krzysiek").
      if (step === 2 && known) setName(known.nominative);
      return next();
    }
    const custom = occasion === "Inna okazja" ? customOccasion.trim() : occasion === "Bez okazji" ? "" : occasion;
    const occasionType = occasion === "Urodziny" ? "urodziny" : custom.toLowerCase() === "imieniny" ? "imieniny" : "custom";
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occasionType, customOccasion: occasionType === "custom" ? custom || undefined : undefined,
          recipientType: recipientType || undefined,
          recipientName: shownName, hobbies: notes.trim() || undefined, senderName: sender.trim() || undefined,
          age: age ? Number(age) : null,
          motif: motif || "tort",
          mood: mood || "wesola", musicStyle: "biesiadna", email: email.trim(),
          acceptTerms: terms, acceptImmediateDelivery: terms,
          facebookConsentVersion: terms ? FACEBOOK_CONSENT_VERSION : undefined,
          allowPublicDistribution: terms, wantsInvoice: false,
          entry: window.__slcEntry,
          marketing: readConsent()?.marketing === true,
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

  const occasionText = occasion === "Inna okazja" ? customOccasion.trim() || "Inna okazja" : occasion || "Bez okazji";
  const recipientText = recipients.find((r) => r.type === recipientType)?.label ?? "";
  const moodText = moods.find((m) => m.value === mood)?.label ?? "Wesoła";
  const ageLabel = occasion === "Urodziny" ? "Ile lat kończy? (opcjonalnie)" : "Wiek (opcjonalnie)";

  return <form ref={formRef} className="song-form wizard" id="zamow" onSubmit={submit}>
    <h2><GiftIcon /> Zamów swoją piosenkę</h2>
    <div className="wizard-progress" aria-label={`Krok ${step + 1} z ${STEPS.length}: ${STEPS[step]}`}>
      {STEPS.map((s, i) => <span key={s} className={i <= step ? "done" : undefined} />)}
    </div>

    <div key={step} className={`wizard-step ${dir}`}>
      {step === 0 && <fieldset>
        <legend>Na jaką okazję?</legend>
        <div className="occasions">
          {occasions.map(({ label, Icon }) => <button type="button" key={label} aria-pressed={occasion === label}
            onClick={() => { setOccasion(label); if (label !== "Inna okazja") next(); }}>
            <span><Icon />{label}</span>
          </button>)}
        </div>
        {occasion === "Inna okazja" && <div className="other-occasions">
          <p>Wybierz okazję:</p>
          <div className="other-occasion-list">
            {otherOccasions.map((label) => <button type="button" key={label} aria-pressed={customOccasion === label}
              onClick={() => { setCustomOccasion(label); next(); }}>{label}</button>)}
          </div>
          <label>albo wpisz własną:
            <input value={customOccasion} onChange={(e) => setCustomOccasion(e.target.value)}
              placeholder="Np. obrona dyplomu" maxLength={100} />
          </label>
          <button className="wine-button">Dalej</button>
        </div>}
        {occasion && occasion !== "Inna okazja" && <NextButton />}
      </fieldset>}

      {step === 1 && <fieldset>
        <legend>Dla kogo jest piosenka?</legend>
        <div className="occasions recipients">
          {recipients.map((r) => <button type="button" key={r.type} aria-pressed={recipientType === r.type}
            onClick={() => { setRecipientType(r.type); next(); }}>
            <span>{r.label}{r.hint && <small>{r.hint}</small>}</span>
          </button>)}
        </div>
        {recipientType && <NextButton />}
      </fieldset>}

      {step === 2 && <>
        <label>{female ? "Jak ona ma na imię?" : "Jak on ma na imię?"}
          <input autoFocus required minLength={2} maxLength={60} value={name} onChange={(e) => setName(capitalizeName(e.target.value))}
            autoCapitalize="words" placeholder={female ? "Np. Kasia" : "Np. Krzysiek"} />
        </label>
        {known && <p className="name-preview">
          Na kartce: <b>„Piosenka dla {known.genitive}”</b><br />W piosence: <b>„{known.vocative}!”</b>
        </p>}
        <label>{ageLabel}
          <input type="number" inputMode="numeric" min={1} max={120} value={age} onChange={(e) => setAge(e.target.value)} />
        </label>
        <button className="wine-button">Dalej</button>
      </>}

      {step === 3 && <>
        <label>Od kogo? (opcjonalnie)
          <input autoFocus maxLength={80} value={sender} onChange={(e) => setSender(capitalizeFirst(e.target.value))}
            placeholder="Np. Od Pawła lub Od całej rodziny" aria-describedby="sender-hint" />
          <small id="sender-hint" className="font-normal">Ten podpis pojawi się na kartce i w teledysku.</small>
        </label>
        <label>{female ? "Kilka słów o niej" : "Kilka słów o nim"} (opcjonalnie)
          <span className="notes"><textarea maxLength={400} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder={`Np. pasje, cechy, wspólne wspomnienia, za co ${female ? "ją" : "go"} cenisz…`} /><small>{notes.length} / 400</small></span>
        </label>
        <button className="wine-button">{sender.trim() || notes.trim() ? "Dalej" : "Pomiń"}</button>
      </>}

      {step === 4 && <fieldset>
        <legend>Jaka ma być piosenka?</legend>
        <div className="occasions">
          {moods.map((m) => <button type="button" key={m.value} aria-pressed={mood === m.value}
            onClick={() => { setMood(m.value); next(); }}>
            <span>{m.label}</span>
          </button>)}
        </div>
        {mood && <NextButton />}
      </fieldset>}

      {step === 5 && <fieldset>
        <legend>Wybierz prezent w teledysku</legend>
        <div className="occasions motifs">
          {motifs.map(({ value, label, Icon, wide }) => <button type="button" key={value} aria-pressed={motif === value} className={wide ? "wide" : undefined}
            onClick={() => { setMotif(value); next(); }}>
            <span><Icon />{label}</span>
          </button>)}
        </div>
        {motif && <NextButton />}
      </fieldset>}

      {step === SUMMARY && <>
        <p className="wizard-title">Sprawdź, czy wszystko się zgadza</p>
        <dl className="wizard-summary">
          <Row label="Okazja" value={occasionText} onEdit={() => edit(0)} />
          <Row label="Dla kogo" value={recipientText} onEdit={() => edit(1)} />
          <Row label="Imię" value={<>{shownName}{known && <small>na kartce: „dla {known.genitive}”, w piosence: „{known.vocative}”</small>}</>} onEdit={() => edit(2)} />
          {age && <Row label="Wiek" value={age} onEdit={() => edit(2)} />}
          <Row label="Od kogo" value={sender.trim() || "—"} onEdit={() => edit(3)} />
          {notes.trim() && <Row label={female ? "O niej" : "O nim"} value={notes.trim()} onEdit={() => edit(3)} />}
          <Row label="Charakter" value={moodText} onEdit={() => edit(4)} />
          <Row label="Prezent" value={motifs.find((m) => m.value === motif)?.label ?? "Tort"} onEdit={() => edit(5)} />
        </dl>
        <div className="order-product">
          <p><b>Piosenka z teledyskiem</b> — tekst, muzyka i wokal stworzone {known ? `dla ${known.genitive}` : `dla: ${shownName}`}, plik wideo MP4 (Full HD) i MP3, na e-mail zwykle w kilka minut po płatności (najpóźniej 48 h).</p>
          <p className="order-price"><span>Do zapłaty jednorazowo</span><b>{formatPricePln()} brutto</b></p>
          <p className="order-note">Bez dodatkowych opłat i subskrypcji. Płatność: BLIK, szybki przelew, karta, Google Pay lub Apple Pay.</p>
        </div>
        <label>Twój adres e-mail *
          <input type="email" autoComplete="email" required maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="Tu wyślemy link do teledysku" />
          <small className="font-normal">Jeśli płatność się nie dokończy, wyślemy jedno przypomnienie z linkiem do płatności.</small>
        </label>
        <label className="consent"><input type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span>Akceptuję <Link href="/regulamin" target="_blank">regulamin</Link> i <Link href="/polityka-prywatnosci" target="_blank">politykę prywatności</Link>. Proszę o rozpoczęcie realizacji od razu po płatności i przyjmuję do wiadomości utratę prawa odstąpienia po spełnieniu świadczenia. Zgadzam się na publiczną publikację teledysku na YouTube i Facebooku StoLatCi.pl oraz jego fragmentów na YouTube, Instagramie i Facebooku. W filmie mogą pojawić się imię, dedykacja i inne informacje wpisane w formularzu. Nie podawaj nazwisk, danych kontaktowych ani danych wrażliwych. *</span></label>
        {error && <p role="alert">{error}</p>}
        <button className="wine-button" disabled={busy}><MusicalNoteIcon />{busy ? "Przekierowanie do płatności…" : `Zamawiam i płacę ${formatPricePln()}`}</button>
      </>}
    </div>

    {step > 0 && <button type="button" className="wizard-back" onClick={() => { setEditing(false); go(editing ? SUMMARY : step - 1); }}>
      <ArrowLeftIcon /> {editing ? "Wróć do podsumowania" : "Wstecz"}
    </button>}
  </form>;
}

function Row({ label, value, onEdit }: { label: string; value: ReactNode; onEdit: () => void }) {
  return <div>
    <dt>{label}</dt>
    <dd>{value}</dd>
    <button type="button" onClick={onEdit}>Zmień</button>
  </div>;
}

/** Shown under a choice that is already made (e.g. after "Wstecz"): go on without clicking it again. */
function NextButton() {
  return <button className="wine-button wizard-next">Dalej</button>;
}
