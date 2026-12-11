"use client";

import { Fragment, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { BoltIcon, CameraIcon, ChevronDownIcon, RadioIcon, XMarkIcon, ArrowLeftIcon, CakeIcon, CalendarDaysIcon, GiftIcon, EllipsisHorizontalIcon, HandRaisedIcon, HeartIcon, MusicalNoteIcon, SparklesIcon, StarIcon, UserGroupIcon, UserIcon, UsersIcon } from "@heroicons/react/24/outline";
import { CONCERT_EXTRA_GROSZE, FACEBOOK_CONSENT_VERSION, formatPricePln, isChristmasSeason, singerExtraGrosze } from "@/lib/config";
import { capitalizeFirst, capitalizeName } from "@/lib/validation/names";
import { genderOf, genderOfName, lookupName } from "@/lib/names";
import { CONSENT_CHANGED_EVENT, readConsent, saveConsent } from "@/lib/consent";
import { ENSEMBLES } from "@/lib/ensembles";
import { suggestEmail } from "@/lib/email/typos";
import { formProgressId, reportFormStep } from "@/lib/form-progress-client";
import { autoSongMood } from "@/lib/song-mood";
import type { ComponentType, SVGProps } from "react";
import { ChristmasTreeIcon } from "@/components/icons/ChristmasTreeIcon";
import { SantaHatIcon } from "@/components/icons/SantaHatIcon";
import { CHRISTMAS_MOTIFS, type Ensemble, type OrderMotif, type RecipientType } from "@/types/order";
import { RECIPIENT_GENITIVE, wizardArt } from "@/components/generator/wizard-art";
import { NO_PHOTO, PhotoStep, photoComplete, photoPayload, type PhotoChoice } from "@/components/generator/PhotoStep";
import { PHOTO_EXTRA_GROSZE } from "@/lib/config";

/** Fired by the wizard host when an occasion tile outside the form opens it (detail: the label). */
export const WIZARD_OCCASION_EVENT = "slc:wizard-occasion";

function onConsentChange(onChange: () => void) {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
}

type OccasionChoice = { label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> };
const occasions: OccasionChoice[] = [
  { label: "Urodziny", Icon: CakeIcon },
  { label: "Imieniny", Icon: GiftIcon },
  { label: "Rocznica", Icon: CalendarDaysIcon },
  { label: "Na przeprosiny", Icon: HandRaisedIcon },
  { label: "Inna okazja", Icon: EllipsisHorizontalIcon },
  { label: "Bez okazji", Icon: MusicalNoteIcon },
];

/**
 * December only, right after "Urodziny" and "Imieniny": a ready Christmas song, so the mood and gift steps
 * are skipped. "Mikołaj": Santa sings (the occasion is Mikołajki on 6 December, then Christmas);
 * "Święta": a Christmas tree. Santa's tile is first until Mikołajki, then Christmas is.
 */
const CHRISTMAS_OCCASIONS: Record<string, OrderMotif> = { "Mikołaj": "mikolaj", "Święta": "choinka" };
const SANTA_FIRST_UNTIL = Date.parse("2026-12-07T00:00:00+01:00");
const santaOccasion: OccasionChoice = { label: "Mikołaj", Icon: SantaHatIcon };
const christmasOccasion: OccasionChoice = { label: "Święta", Icon: StarIcon };

/** The occasion tiles as the form shows them today (Christmas ones in December). */
export function useOccasionChoices(): OccasionChoice[] {
  const [december] = useState(() => isChristmasSeason());
  const [santaFirst] = useState(() => Date.now() < SANTA_FIRST_UNTIL);
  // Birthdays and name days always first, the Christmas tiles right after them.
  return december
    ? [...occasions.slice(0, 2), ...(santaFirst ? [santaOccasion, christmasOccasion] : [christmasOccasion, santaOccasion]), ...occasions.slice(2)]
    : occasions;
}

/** Shown after "Inna okazja": one tap picks it, or the customer types their own. */
const otherOccasions = [
  "Walentynki", "Ślub", "Zaręczyny", "Dzień Matki", "Dzień Ojca", "Dzień Babci", "Dzień Dziadka",
  "Dzień Kobiet", "Emerytura", "Awans", "Nowa praca", "Powrót do zdrowia", "Podziękowanie",
];

/** "inna": someone else close, with no type; the gender comes from the name. */
type RecipientChoice = RecipientType | "inna";
const recipients: Array<{ type: RecipientChoice; label: string; question: string; wide?: boolean }> = [
  { type: "mama", label: "Mama", question: "Jak ma na imię Twoja mama?" },
  { type: "tata", label: "Tata", question: "Jak ma na imię Twój tata?" },
  { type: "zona", label: "Żona", question: "Jak ma na imię Twoja żona?" },
  { type: "maz", label: "Mąż", question: "Jak ma na imię Twój mąż?" },
  { type: "partnerka", label: "Partnerka", question: "Jak ma na imię Twoja ukochana?" },
  { type: "partner", label: "Partner", question: "Jak ma na imię Twój ukochany?" },
  { type: "corka", label: "Córka", question: "Jak ma na imię Twoja córka?" },
  { type: "syn", label: "Syn", question: "Jak ma na imię Twój syn?" },
  { type: "babcia", label: "Babcia", question: "Jak ma na imię Twoja babcia?" },
  { type: "dziadek", label: "Dziadek", question: "Jak ma na imię Twój dziadek?" },
  { type: "siostra", label: "Siostra", question: "Jak ma na imię Twoja siostra?" },
  { type: "brat", label: "Brat", question: "Jak ma na imię Twój brat?" },
  { type: "przyjaciolka", label: "Przyjaciółka", question: "Jak ma na imię Twoja przyjaciółka?" },
  { type: "przyjaciel", label: "Przyjaciel", question: "Jak ma na imię Twój przyjaciel?" },
  { type: "inna", label: "Inna bliska osoba", question: "Jak ma na imię ta osoba?", wide: true },
];

/**
 * "Wybierz styl kartki": each card style is a mood, and the mood also sets the song's music
 * (never said in the form). Thumbnails: public/images/kreator/styl-<mood>.webp, real cards made
 * with the production generator on 2026-12-11.
 */
const moods = [
  { value: "wesola", label: "Wesoła" },
  { value: "zabawna", label: "Zabawna" },
  { value: "wzruszajaca", label: "Wzruszająca" },
  { value: "uroczysta", label: "Uroczysta" },
] as const;

/** A tapped choice lights up for LIT_MS, then the card fades out (LEAVE_MS) and the next one slides in. */
const LIT_MS = 220;
const LEAVE_MS = 180;

type MotifChoice = { value: OrderMotif; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>>; wide?: boolean };

/** What the card and film show; "Postacie" opens the next card with the characters. */
const motifs: MotifChoice[] = [
  { value: "tort", label: "Tort", Icon: CakeIcon },
  { value: "balony", label: "Balony", Icon: SparklesIcon },
  { value: "niespodzianka", label: "Niespodzianka", Icon: GiftIcon, wide: true },
];
/** December only, free: the tree with gifts and Santa Claus, right among the motifs. */
const christmasTree: MotifChoice = { value: "choinka", label: "Choinka z prezentami", Icon: ChristmasTreeIcon, wide: true };
const santa: MotifChoice = { value: "mikolaj", label: ENSEMBLES.mikolaj.label, Icon: SantaHatIcon, wide: true };
const isChristmasMotif = (motif: string) => (CHRISTMAS_MOTIFS as readonly string[]).includes(motif);

/** The singers on the card; they also choose the voice of the song. */
const singers: MotifChoice[] = [
  { value: "mezczyzna", label: "Przystojny mężczyzna", Icon: UserIcon },
  { value: "kobieta", label: "Piękna kobieta", Icon: HeartIcon },
  { value: "duet", label: "Duet: mężczyzna i kobieta", Icon: UsersIcon },
  { value: "zespol", label: "Zespół", Icon: UserGroupIcon },
];
const isSinger = (motif: string) => singers.some((s) => s.value === motif);

/** Musicians on the card ("Muzycy"): they play in the film and set the arrangement, no lip-sync. */
const ENSEMBLE_ICONS: Record<Ensemble, MotifChoice["Icon"]> = {
  orkiestra_deta: MusicalNoteIcon, orkiestra_gornicza: MusicalNoteIcon, gorale: UserGroupIcon, folk: UserGroupIcon, akordeon: StarIcon, kot: SparklesIcon, lata80: BoltIcon, lata60: RadioIcon, mikolaj: SantaHatIcon, trzej_krolowie: StarIcon,
};
const musicians: MotifChoice[] = (Object.keys(ENSEMBLES) as Ensemble[]).map((value) => ({ value, label: ENSEMBLES[value].label, Icon: ENSEMBLE_ICONS[value] }));
const isMusician = (motif: string) => musicians.some((m) => m.value === motif);
/** "Styl": a band of an era sets the sound of the whole song; its own card under "Postacie". */
const ERA_MOTIFS: readonly string[] = ["lata60", "lata80"];
const styles: MotifChoice[] = ERA_MOTIFS.map((era) => musicians.find((m) => m.value === era)!);
const isStyle = (motif: string) => ERA_MOTIFS.includes(motif);
/** "Postacie": Santa and the Three Kings (free, December only), the singers, then the musicians
 *  (the bands of the 80s and 60s too: the "Styl" card is hidden for now). */
const allCharacters: MotifChoice[] = [
  ...musicians.filter((m) => isChristmasMotif(m.value)),
  ...singers,
  ...musicians.filter((m) => !isChristmasMotif(m.value)),
];
/** The "Styl" card (the era bands on their own) is hidden; they are under "Postacie". */
const SHOW_STYLES = false;
const isCharacter = (motif: string) => isSinger(motif) || isMusician(motif);
/** The extra card of the gift step a motif belongs to. */
const subCardOf = (motif: string): SubCard => (SHOW_STYLES && isStyle(motif) ? "styles" : allCharacters.some((m) => m.value === motif) ? "characters" : "");
type SubCard = "" | "characters" | "styles" | "photo";

const STEPS = ["Okazja", "Dla kogo", "Imię", "Dedykacja", "Styl kartki", "Motyw", "Podsumowanie"];
const SUMMARY = STEPS.length - 1;
/** "Styl kartki" (step 4): only in the admin panel; customers get the default card and a mood picked from the occasion. */
const STYLE_STEP = 4;
/**
 * "Prezent" (step 5): only in the admin panel. Customers go from the dedication to the summary (the
 * card's picture comes from the occasion); "Teledysk z Twoich zdjęć" is a tile in the summary that
 * opens the same photo card here.
 */
const MOTIF_STEP = 5;

/**
 * "Teledysk z Twoich zdjęć" (photo card): the gift on the card comes with the occasion — a cake for
 * a birthday, a name day or an anniversary; a wrapped gift otherwise.
 */
function photoMotif(occasion: string, customOccasion: string): OrderMotif {
  const name = (occasion === "Inna okazja" ? customOccasion : occasion).toLowerCase();
  return /urodzin|imienin|rocznic|ślub|wesel|jubileusz/.test(name) ? "tort" : "niespodzianka";
}

/** "rok", "lata" or "lat" after an age. */
function yearsWord(n: number): string {
  if (n === 1) return "rok";
  return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "lata" : "lat";
}

interface OrderFormProps {
  /** The same steps in the admin panel; the film is made without payment. */
  admin?: boolean;
  /** "sheet": the full-screen wizard (top bar, picture with the dedication, one question below). */
  layout?: "inline" | "sheet";
  /** Sheet: an occasion already tapped outside the form (it starts at "Dla kogo"). */
  initialOccasion?: string;
  /** Sheet: the close button. */
  onClose?: () => void;
  /** Sheet: the step shown, so the host knows the customer has started. */
  onStep?: (step: number) => void;
  /** Admin "Sama piosenka": only the MP3 (no card, film or e-mail); called with the new order id. */
  audioOnly?: boolean;
  onCreated?: (orderId: string) => void;
}

export function OrderForm({ admin = false, layout = "inline", initialOccasion, onClose, onStep, audioOnly = false, onCreated }: OrderFormProps = {}) {
  const sheet = layout === "sheet";
  const [step, setStep] = useState(() => (initialOccasion && initialOccasion !== "Inna okazja" ? 1 : 0));
  /** Slide direction of the current step; empty before the first move (no animation on load). */
  const [dir, setDir] = useState<"" | "from-left" | "from-right">("");
  /** Editing from the summary: the next step goes back to it. */
  const [editing, setEditing] = useState(false);
  const [occasion, setOccasion] = useState(initialOccasion ?? "");
  /** December (Warsaw): the free Christmas tree and Santa Claus are offered. */
  const [december] = useState(() => isChristmasSeason());
  const shownMotifs = december ? [...motifs, christmasTree] : motifs;
  const [santaFirst] = useState(() => Date.now() < SANTA_FIRST_UNTIL);
  const shownOccasions = useOccasionChoices();
  /** A Christmas tile: the song is ready (mood and gift chosen), steps 4 and 5 are skipped. */
  const christmasPick = occasion in CHRISTMAS_OCCASIONS;
  /** What the occasion is called in the song and on the card. */
  const occasionName = occasion === "Mikołaj" ? (santaFirst ? "Mikołajki" : "Święta") : occasion;
  const characters = december ? allCharacters : allCharacters.filter((m) => !isChristmasMotif(m.value));
  const [customOccasion, setCustomOccasion] = useState("");
  const [recipientType, setRecipientType] = useState<RecipientChoice | "">("");
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [sender, setSender] = useState("");
  const [notes, setNotes] = useState("");
  const [mood, setMood] = useState(() => (initialOccasion && CHRISTMAS_OCCASIONS[initialOccasion] ? "wesola" : ""));
  const [motif, setMotif] = useState<OrderMotif | "">(() => (initialOccasion && CHRISTMAS_OCCASIONS[initialOccasion]) || "");
  /** The singers or musicians card of the gift step is open. */
  const [subCard, setSubCard] = useState<SubCard>("");
  const [email, setEmail] = useState("");
  /** The customer left the e-mail field (the typo hint shows only then, not while typing). */
  const [emailLeft, setEmailLeft] = useState(false);
  /** The address the customer kept despite the hint ("Nie, adres jest dobry"). */
  const [emailKept, setEmailKept] = useState("");
  /** "jan@gmial.com" → "jan@gmail.com": asked once, never blocks. */
  const emailTypo = !admin && emailLeft && email.trim() !== emailKept ? suggestEmail(email) : null;
  const [terms, setTerms] = useState(false);
  /** Optional: e-mails about news and offers (asked here; the consent to publish the film is asked under the clip). */
  const [newsletter, setNewsletter] = useState(false);
  /** Panel only: publish the film on YouTube and Facebook, as a customer's with consent. */
  const [publish, setPublish] = useState(true);
  /** Panel only: a film with photos is published only when ticked (off by default). */
  const [publishPhoto, setPublishPhoto] = useState(false);
  /** Paid extra "Koncert Życzeń"; the panel can make it grey (too many songs waiting) or hide it,
   *  and it is hidden while the live stream is off. Asked again on reaching the summary. */
  const [concert, setConcert] = useState(false);
  const [photo, setPhoto] = useState<PhotoChoice>(NO_PHOTO);
  const [concertMode, setConcertMode] = useState<"open" | "paused" | "hidden">("hidden");
  /** Gift tiles the panel can switch on ("Postacie", "Niespodzianka"); hidden until it says so. The admin always sees them. */
  const [giftOptions, setGiftOptions] = useState({ characters: admin, surprise: admin });
  useEffect(() => {
    if (admin) return;
    let live = true;
    fetch("/api/form/options", { cache: "no-store" }).then((r) => r.json())
      .then((d: { characters?: boolean; surprise?: boolean }) => { if (live) setGiftOptions({ characters: d.characters === true, surprise: d.surprise === true }); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [admin]);
  const atSummary = step === SUMMARY;
  useEffect(() => {
    if (admin) return;
    let live = true;
    fetch("/api/concert/option", { cache: "no-store" }).then((r) => r.json())
      .then((d: { mode?: "open" | "paused" | "hidden" }) => { if (live && d.mode) setConcertMode(d.mode); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [admin, atSummary]);
  // The live concert plays the film on our YouTube channel: choosing it is the consent to publish it.
  // A film with the customer's photo is never published (so no concert either).
  const concertOn = concert && concertMode === "open" && !photo.recipient;
  /** No cookie choice yet (the banner was ignored): the summary asks once more, unticked. */
  const cookiesUndecided = useSyncExternalStore(onConsentChange, () => readConsent() === null, () => false);
  const [adsConsent, setAdsConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  const gender = recipientType === "inna" ? genderOfName(name) : recipientType ? genderOf(recipientType) : "male";
  const female = gender === "female";
  const known = recipientType && name.trim().length >= 2 ? lookupName(name, gender) : null;
  const shownName = known?.nominative ?? name.trim();
  /** The photo step is offered to customers, for adults only. */
  const photoOffered = !(admin && audioOnly) && !(age && Number(age) < 18);
  const withPhoto = photoOffered && photoComplete(photo);

  const panelRef = useRef<HTMLDivElement>(null);
  /** Sheet: more of the question below the fold (a small arrow says so). */
  const [more, setMore] = useState(false);
  useEffect(() => {
    const panel = panelRef.current;
    if (!sheet || !panel) return;
    // "Dalej" on screen says it itself; under "Inna okazja" it sits below the list, out of sight.
    const nextInView = () => {
      const box = panel.getBoundingClientRect();
      return [...panel.querySelectorAll(".step-button")].some((b) => {
        const r = b.getBoundingClientRect();
        return r.top >= box.top && r.bottom <= box.bottom + 1;
      });
    };
    const check = () => setMore(panel.scrollHeight - panel.scrollTop - panel.clientHeight > 24 && !nextInView());
    const resized = new ResizeObserver(check);
    resized.observe(panel);
    const changed = new MutationObserver(check);
    changed.observe(panel, { childList: true, subtree: true });
    panel.addEventListener("scroll", check, { passive: true });
    return () => { resized.disconnect(); changed.disconnect(); panel.removeEventListener("scroll", check); };
  }, [sheet]);
  // Keep the top of the form (in the sheet: of the question) in view when a step changes (not on the first render).
  useEffect(() => {
    if (!dir) return;
    if (sheet) { panelRef.current?.scrollTo({ top: 0 }); return; }
    const top = formRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step, dir, sheet]);

  function go(to: number) {
    setDir(to < step ? "from-left" : "from-right");
    setStep(to);
    setError("");
    onStep?.(to);
    if (!admin) reportFormStep(to);
  }

  // Opened from an occasion tile (already on step 2): the form counts as started.
  useEffect(() => {
    if (!admin && step > 0) reportFormStep(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, []);

  /** The same choice as tapping an occasion tile in the first step. */
  function chooseOccasion(label: string) {
    setOccasion(label);
    // A Christmas tile picks the gift and a cheerful song itself.
    if (CHRISTMAS_OCCASIONS[label]) { setMotif(CHRISTMAS_OCCASIONS[label]); setMood("wesola"); }
  }
  // An occasion tile on the page tapped while the sheet already exists: that occasion, then "Dla kogo".
  const chooseFromPage = useEffectEvent((label: string) => {
    chooseOccasion(label);
    setEditing(false);
    setSubCard("");
    go(label === "Inna okazja" ? 0 : 1);
  });
  useEffect(() => {
    if (!sheet) return;
    const onOccasion = (e: Event) => chooseFromPage((e as CustomEvent<string>).detail);
    window.addEventListener(WIZARD_OCCASION_EVENT, onOccasion);
    return () => window.removeEventListener(WIZARD_OCCASION_EVENT, onOccasion);
  }, [sheet]);
  /** A tapped choice lights up (burgundy, a short pop) and only then the next card slides in. */
  const [picking, setPicking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** Lights the choice, fades the card out, then runs `then` (the next card). */
  const pickThen = (then: () => void) => {
    setPicking(true);
    setTimeout(() => setLeaving(true), LIT_MS);
    setTimeout(() => { setPicking(false); setLeaving(false); then(); }, LIT_MS + LEAVE_MS);
  };
  /** "Postacie" lit while it opens its card. */
  const [openingCharacters, setOpeningCharacters] = useState(false);
  /** "Teledysk z Twoich zdjęć" lit while it opens its card. */
  const [openingPhoto, setOpeningPhoto] = useState(false);
  /** A gift, singers or musicians replace the photo card (one or the other). */
  const chooseMotif = (value: OrderMotif) => { setMotif(value); setPhoto(NO_PHOTO); };
  /** "Styl" lit while it opens its card. */
  const [openingStyles, setOpeningStyles] = useState(false);
  const pick = (apply: () => void, advance = true) => {
    if (picking) return;
    apply();
    if (!advance) return;
    pickThen(next);
  };
  const next = () => {
    if (editing) {
      setEditing(false);
      go(SUMMARY);
    } else go(christmasPick && step === 3 ? SUMMARY : !admin && step === 3 ? SUMMARY : step + 1);
  };
  /** Customers: "Teledysk z Twoich zdjęć" from the summary, back to it when done or skipped. */
  const openPhoto = () => {
    setEditing(true);
    setDir("from-right");
    setSubCard("photo");
    go(MOTIF_STEP);
  };
  const edit = (to: number) => {
    setEditing(true);
    if (to === 5) setSubCard(withPhoto ? "photo" : subCardOf(motif));
    go(to);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < SUMMARY) {
      // "Ali", "krzyska" → the name as it is written ("Ala", "Krzysiek").
      if (step === 2 && known) setName(known.nominative);
      if (step === 5 && subCard === "photo") {
        if (!photoComplete(photo)) {
          setError("Dodaj zdjęcie, wskaż twarz i potwierdź zgodę osób ze zdjęć.");
          return;
        }
        setMotif(photoMotif(occasion, customOccasion));
      }
      return next();
    }
    // A likely typo in the e-mail: ask about it before the payment, once.
    if (!admin && suggestEmail(email) && email.trim() !== emailKept) {
      setEmailLeft(true);
      document.getElementById("order-email")?.focus();
      return;
    }
    const custom = occasion === "Inna okazja" ? customOccasion.trim() : occasion === "Bez okazji" ? "" : occasionName;
    const occasionType = occasion === "Urodziny" ? "urodziny" : custom.toLowerCase() === "imieniny" ? "imieniny" : "custom";
    setBusy(true);
    setError("");
    if (!admin && cookiesUndecided && adsConsent) saveConsent({ analytics: true, marketing: true });
    try {
      const details = {
        occasionType, customOccasion: occasionType === "custom" ? custom || undefined : undefined,
        recipientType: recipientType && recipientType !== "inna" ? recipientType : undefined,
        recipientName: shownName, hobbies: notes.trim() || undefined, senderName: sender.trim() || undefined,
        age: age ? Number(age) : null,
        motif: motif || "tort",
        mood: admin ? mood || "wesola" : christmasPick ? "wesola" : autoSongMood(custom), musicStyle: "biesiadna",
      };
      const response = admin
        ? await fetch("/api/admin/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(audioOnly ? { ...details, audioOnly: true }
            : { ...details, email: email.trim() || undefined, publish: withPhoto ? publishPhoto : publish, photo: withPhoto ? photoPayload(photo) : undefined }),
        })
        : await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...details, email: email.trim(),
            acceptTerms: terms, acceptImmediateDelivery: terms,
            // The consent to publish is asked on the order page, under the clip; only the concert asks it here.
            facebookConsentVersion: concertOn && !withPhoto ? FACEBOOK_CONSENT_VERSION : undefined,
            allowPublicDistribution: concertOn && !withPhoto, wantsInvoice: false, concert: concertOn && !withPhoto,
            marketingEmails: newsletter,
            photo: withPhoto ? photoPayload(photo) : undefined,
            entry: window.__slcEntry,
            formId: formProgressId(),
            marketing: readConsent()?.marketing === true,
          }),
        });
      const result = await response.json();
      // The panel goes straight to the order page, as the customer sees it after paying.
      const target = admin ? result.orderUrl : result.checkoutUrl;
      if (!response.ok || !target) {
        setError(result.error || (admin ? "Nie udało się utworzyć filmu." : "Nie udało się rozpocząć płatności. Spróbuj ponownie."));
        setBusy(false);
        return;
      }
      if (audioOnly && onCreated && result.order?.id) {
        onCreated(result.order.id);
        setBusy(false);
        return;
      }
      window.location.assign(target);
    } catch {
      setError("Błąd połączenia. Spróbuj ponownie za chwilę.");
      setBusy(false);
    }
  }

  const occasionText = occasion === "Inna okazja" ? customOccasion.trim() || "Inna okazja" : occasionName || "Bez okazji";
  const recipientText = recipients.find((r) => r.type === recipientType)?.label ?? "";
  const moodText = moods.find((m) => m.value === mood)?.label ?? "Wesoła";
  const ageLabel = occasion === "Urodziny" ? "Ile lat kończy? (opcjonalnie)" : "Wiek (opcjonalnie)";

  // Customers never see "Styl kartki": the bar and "Krok x z y" count without it.
  const shownSteps = admin ? STEPS : STEPS.filter((_, i) => i !== STYLE_STEP && i !== MOTIF_STEP);
  // The photo card (step 5) is opened from the summary: counted as the summary.
  const shownStep = admin ? step : step >= STYLE_STEP ? shownSteps.length - 1 : step;
  const progress = <div className="wizard-progress" aria-label={`Krok ${shownStep + 1} z ${shownSteps.length}: ${shownSteps[shownStep]}`}>
    {shownSteps.map((s, i) => <span key={s} className={i <= shownStep ? "done" : undefined} />)}
  </div>;
  const canGoBack = step > 0 || editing;
  function back() {
    // From the singers or musicians card, back to the gifts first.
    if (step === 5 && subCard && admin) { setDir("from-left"); setSubCard(""); return; }
    setEditing(false);
    if (!admin && step === MOTIF_STEP) { setSubCard(""); go(SUMMARY); return; }
    go(editing ? SUMMARY : christmasPick && step === SUMMARY ? 3 : !admin && step === SUMMARY ? 3 : step - 1);
  }

  const body = <div key={`${step}${subCard && step === 5 ? `-${subCard}` : ""}`} className={`wizard-step ${dir}${picking ? " picking" : ""}${leaving ? " leaving" : ""}`}>
      {step === 0 && <fieldset>
        <legend>Na jaką okazję?</legend>
        <div className="occasions">
          {shownOccasions.map(({ label, Icon }) => <button type="button" key={label} aria-pressed={occasion === label}
            onClick={() => pick(() => chooseOccasion(label), label !== "Inna okazja")}>
            <span><Icon />{label}</span>
          </button>)}
        </div>
        {occasion === "Inna okazja" && <div className="other-occasions">
          <p>Wybierz okazję:</p>
          <div className="other-occasion-list">
            {otherOccasions.map((label) => <button type="button" key={label} aria-pressed={customOccasion === label}
              onClick={() => pick(() => setCustomOccasion(label))}>{label}</button>)}
          </div>
          <label>albo wpisz własną:
            <input value={customOccasion} onChange={(e) => setCustomOccasion(e.target.value)}
              placeholder="Np. obrona dyplomu" maxLength={100} />
          </label>
          <button className="wine-button step-button">Dalej</button>
        </div>}
        {occasion && occasion !== "Inna okazja" && <NextButton />}
      </fieldset>}

      {step === 1 && <fieldset>
        <legend>Dla kogo jest prezent?</legend>
        <div className="occasions recipients">
          {recipients.map((r) => <button type="button" key={r.type} aria-pressed={recipientType === r.type}
            className={r.wide ? "wide" : undefined} onClick={() => pick(() => setRecipientType(r.type))}>
            <span>{r.label}</span>
          </button>)}
        </div>
        {recipientType && <NextButton />}
      </fieldset>}

      {step === 2 && <>
        <label>{recipients.find((r) => r.type === recipientType)?.question ?? "Jak ma na imię?"}
          <input autoFocus required minLength={2} maxLength={60} value={name} onChange={(e) => setName(capitalizeName(e.target.value))}
            autoCapitalize="words" placeholder={recipientType === "inna" ? "Np. Kasia lub Krzysiek" : female ? "Np. Kasia" : "Np. Krzysiek"}
            aria-describedby="name-hint" />
          <small id="name-hint" className="font-normal">To imię pojawi się w piosence i teledysku.</small>
        </label>
        {known && <p className="name-preview">
          Na kartce: <b>„Piosenka dla {known.genitive}”</b><br />W piosence: <b>„{known.vocative}!”</b>
        </p>}
        <label>{ageLabel}
          <input type="number" inputMode="numeric" min={1} max={120} value={age} onChange={(e) => setAge(e.target.value)} />
        </label>
        <button className="wine-button step-button">Dalej</button>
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
        <button className="wine-button step-button">{sender.trim() || notes.trim() ? "Dalej" : "Pomiń"}</button>
      </>}

      {step === 4 && <fieldset>
        <legend>Wybierz styl kartki</legend>
        <div className="occasions card-styles">
          {moods.map((m) => <button type="button" key={m.value} aria-pressed={mood === m.value}
            onClick={() => pick(() => setMood(m.value))}>
            <span>
              <Image src={`/images/kreator/styl-${m.value}.webp`} alt={`Kartka: ${m.label.toLowerCase()}`} width={640} height={360} sizes="(min-width: 700px) 240px, 45vw" />
              {m.label}
            </span>
          </button>)}
        </div>
        {mood && <NextButton />}
      </fieldset>}

      {step === 5 && !subCard && <fieldset>
        <legend>Wybierz prezent w teledysku</legend>
        <div className="occasions motifs">
          {shownMotifs.map(({ value, label, Icon, wide }) => <Fragment key={value}>
            {/* "Teledysk z Twoich zdjęć" above "Niespodzianka": the recipient's face on the card (its own card). */}
            {value === "niespodzianka" && photoOffered && <button type="button" aria-pressed={withPhoto || openingPhoto} className="wide photo-motif"
              onClick={() => {
                if (picking) return;
                setOpeningPhoto(true);
                pickThen(() => { setOpeningPhoto(false); setDir("from-right"); setSubCard("photo"); });
              }}>
              <span><CameraIcon />Teledysk z Twoich zdjęć<small className="motif-extra">Nowość</small></span>
            </button>}
            {(value !== "niespodzianka" || giftOptions.surprise) && <button type="button" aria-pressed={motif === value && !withPhoto} className={wide ? "wide" : undefined}
              onClick={() => pick(() => chooseMotif(value))}>
              <span><Icon />{label}{!admin && isChristmasMotif(value) && <small className="motif-extra">Oferta świąteczna</small>}</span>
            </button>}
          </Fragment>)}
          {giftOptions.characters && <button type="button" aria-pressed={(!withPhoto && subCardOf(motif) === "characters") || openingCharacters} className="wide"
            onClick={() => {
              if (picking) return;
              setOpeningCharacters(true);
              pickThen(() => { setOpeningCharacters(false); setDir("from-right"); setSubCard("characters"); });
            }}>
            <span><UserGroupIcon />Postacie</span>
          </button>}
          {SHOW_STYLES && <button type="button" aria-pressed={subCardOf(motif) === "styles" || openingStyles} className="wide"
            onClick={() => {
              if (picking) return;
              setOpeningStyles(true);
              pickThen(() => { setOpeningStyles(false); setDir("from-right"); setSubCard("styles"); });
            }}>
            <span><RadioIcon />Styl</span>
          </button>}
        </div>
        {motif && <NextButton />}
      </fieldset>}

      {step === 5 && subCard === "characters" && <fieldset>
        <legend>Kto wystąpi w teledysku?</legend>
        {!admin && <p className="motif-extra-note">Wokaliści śpiewają w refrenie z ruchem ust, muzycy grają i nadają piosence swoje brzmienie.</p>}
        <div className="occasions motifs">
          {characters.map(({ value, label, Icon, wide }) => <button type="button" key={value} aria-pressed={motif === value} className={wide ? "wide" : undefined}
            onClick={() => pick(() => chooseMotif(value))}>
            {/* Characters are included in the price: no badges (an extra, if ever priced again, still shows). */}
            <span><Icon />{label}{!admin && singerExtraGrosze(value) > 0 && <small className="motif-extra">+{formatPricePln(singerExtraGrosze(value))}</small>}</span>
          </button>)}
        </div>
        {subCardOf(motif) === "characters" && <NextButton />}
      </fieldset>}

      {step === 5 && subCard === "styles" && <fieldset>
        <legend>W jakim stylu ma być piosenka?</legend>
        {!admin && <p className="motif-extra-note">Cała piosenka zabrzmi jak z tamtych lat, a w teledysku zagra zespół z epoki.</p>}
        <div className="occasions motifs">
          {styles.map(({ value, label, Icon }) => <button type="button" key={value} aria-pressed={motif === value}
            onClick={() => pick(() => chooseMotif(value))}>
            <span><Icon />{label}</span>
          </button>)}
        </div>
        {subCardOf(motif) === "styles" && <NextButton />}
      </fieldset>}

      {step === 5 && subCard === "photo" && <PhotoStep value={photo} onChange={(v) => { setPhoto(v); setError(""); }}
        name={shownName} genitive={known?.genitive ?? shownName} female={female}
        onSkip={() => { setPhoto(NO_PHOTO); setDir("from-left"); setSubCard(""); if (!admin) { setEditing(false); go(SUMMARY); } }}
        skipLabel={admin ? undefined : "Wróć do podsumowania"} invented={admin}
        sender={/^\p{L}{2,}$/u.test(sender.trim()) ? capitalizeName(sender.trim()) : undefined} />}
      {step === 5 && subCard === "photo" && error && <p role="alert">{error}</p>}

      {step === SUMMARY && <>
        <p className="wizard-title">Sprawdź, czy wszystko się zgadza</p>
        <dl className="wizard-summary">
          <Row label="Okazja" value={occasionText} onEdit={() => edit(0)} />
          <Row label="Dla kogo" value={recipientText} onEdit={() => edit(1)} />
          <Row label="Imię" value={<>{shownName}{known && <small>na kartce: „dla {known.genitive}”, w piosence: „{known.vocative}”</small>}</>} onEdit={() => edit(2)} />
          {age && <Row label="Wiek" value={age} onEdit={() => edit(2)} />}
          <Row label="Od kogo" value={sender.trim() || "—"} onEdit={() => edit(3)} />
          {notes.trim() && <Row label={female ? "O niej" : "O nim"} value={notes.trim()} onEdit={() => edit(3)} />}
          {admin && <Row label="Styl kartki" value={christmasPick ? "Świąteczna" : moodText} onEdit={() => edit(STYLE_STEP)} />}
          {!admin && withPhoto && <Row label="Dodatek" value={<>Teledysk z Twoich zdjęć · <b>+{formatPricePln(PHOTO_EXTRA_GROSZE)}</b><small>{photo.companion === "self" ? "na karcie: " + shownName + " i Ty" : photo.companion === "woman" ? "obok: piękna kobieta" : photo.companion === "man" ? "obok: przystojny mężczyzna" : `na karcie: ${shownName}`}</small></>} onEdit={openPhoto} />}
          {admin && <Row label="Prezent" value={withPhoto
            ? <>Teledysk z Twoich zdjęć · <b>+{formatPricePln(PHOTO_EXTRA_GROSZE)}</b><small>{photo.companion === "self" ? "na karcie: " + shownName + " i Ty" : photo.companion === "woman" ? "obok: piękna kobieta" : photo.companion === "man" ? "obok: przystojny mężczyzna" : `na karcie: ${shownName}`}</small></>
            : isStyle(motif) ? `Styl: ${ENSEMBLES[motif as Ensemble].label}` : isCharacter(motif) ? `Postać: ${[...characters, santa].find((m) => m.value === motif)?.label}` : shownMotifs.find((m) => m.value === motif)?.label ?? "Tort"} onEdit={() => edit(5)} />}
        </dl>
        {!admin && photoOffered && !withPhoto && !christmasPick && <button type="button" className="photo-addon" onClick={openPhoto}>
          <CameraIcon />
          <span><b>Dodaj teledysk z Twoich zdjęć</b><small>Twarz {known?.genitive ?? shownName} na kartce i w teledysku · +{formatPricePln(PHOTO_EXTRA_GROSZE)}</small></span>
          <small className="motif-extra">Nowość</small>
        </button>}
        {admin && audioOnly ? <p className="order-note">Powstanie sama piosenka (tekst i muzyka w zapisanym stylu), bez kartki i teledysku. MP3 pobierzesz z listy poniżej, nic nie jest publikowane ani wysyłane.</p>
        : admin ? <><label>E-mail do wysyłki filmu
          <input type="email" maxLength={160} value={email} onChange={(e) => setEmail(e.target.value)}
            placeholder="Puste = Twój e-mail admina" />
          <small className="font-normal">Film powstaje bez płatności, dokładnie tak jak u klienta.</small>
        </label>
        {withPhoto ? <label className="consent"><input type="checkbox" checked={publishPhoto} onChange={(e) => setPublishPhoto(e.target.checked)} /><span>Opublikuj teledysk ze zdjęciami na YouTube i Facebooku StoLatCi.pl – tylko jeśli osoby ze zdjęć się na to zgodziły albo są wygenerowane przez AI</span></label>
          : <label className="consent"><input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} /><span>Opublikuj teledysk na YouTube i Facebooku StoLatCi.pl</span></label>}
        </> : <>
        <div className="order-product">
          <p><b>Klip premium z dedykacją</b>: teledysk z piosenką {known ? `dla ${known.genitive}` : `dla: ${shownName}`}, na e-mail kilka minut po płatności. Najpierw posłuchasz początku piosenki, potem zapłacisz BLIK-iem, przelewem, kartą, Google Pay lub Apple Pay. Bez subskrypcji.</p>
        </div>
        {withPhoto ? <p className="order-note">Teledysk ze zdjęciem otrzymasz tylko Ty – nie publikujemy go w mediach społecznościowych.</p> : <>
        {concertMode !== "hidden" && <label className={`concert-option${concertMode === "paused" ? " unavailable" : ""}`}>
          <input type="checkbox" checked={concertOn} disabled={concertMode !== "open"} onChange={(e) => setConcert(e.target.checked)} />
          <span><b>Dodaj do Koncertu Życzeń · +{formatPricePln(CONCERT_EXTRA_GROSZE)}</b>
            {concertMode === "paused"
              ? <small>Chwilowo za dużo zgłoszeń — opcja niedostępna. Piosenkę możesz zamówić normalnie.</small>
              : <small>Piosenka zagra też na żywo w naszej transmisji na YouTube, z dedykacją na ekranie — gdy teledysk będzie gotowy, w kolejności zgłoszeń. Zaznaczając, zgadzasz się na udostępnienie teledysku w mediach społecznościowych StoLatCi.pl (cały na YouTube i Facebooku, fragmenty na YouTube, Instagramie, Facebooku i TikToku).</small>}
          </span>
        </label>}
        </>}
        <label>Twój adres e-mail *
          <input id="order-email" type="email" autoComplete="email" required maxLength={160} value={email}
            onChange={(e) => { setEmail(e.target.value); setEmailLeft(false); }} onBlur={() => setEmailLeft(true)}
            aria-describedby={emailTypo ? "email-typo" : undefined}
            placeholder="Tu wyślemy link do teledysku" />
          <small className="font-normal">Jeśli płatność się nie dokończy, wyślemy do trzech przypomnień z linkiem do płatności (w ciągu 48 godzin, nie w nocy).</small>
        </label>
        {emailTypo && <div id="email-typo" className="email-typo" role="alert">
          <span>Czy chodziło Ci o <b>{emailTypo}</b>?</span>
          <button type="button" onClick={() => { setEmail(emailTypo); setEmailKept(emailTypo); setError(""); }}>Tak, popraw</button>
          <button type="button" className="keep" onClick={() => setEmailKept(email.trim())}>Nie, adres jest dobry</button>
        </div>}
        <label className="consent"><input type="checkbox" required checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span>Akceptuję <Link href="/regulamin" target="_blank">regulamin</Link> i <Link href="/polityka-prywatnosci" target="_blank">politykę prywatności</Link>. Proszę o realizację od razu po płatności i przyjmuję do wiadomości, że tracę wtedy prawo odstąpienia. *</span></label>
        <label className="consent"><input type="checkbox" checked={newsletter} onChange={(e) => setNewsletter(e.target.checked)} /><span>Chcę dostawać mailem przypomnienie o zamówieniu oraz informacje o okazjach i nowościach (opcjonalnie).</span></label>
        </>}
        {!admin && cookiesUndecided && <label className="consent"><input type="checkbox" checked={adsConsent} onChange={(e) => setAdsConsent(e.target.checked)} /><span>Zgadzam się na cookies analityczne i marketingowe: Facebook i Google zmierzą, że reklama przyprowadziła mnie do StoLatCi.pl (<Link href="/polityka-prywatnosci#cookies" target="_blank">więcej</Link>). Nieobowiązkowe, pomaga nam mniej wydawać na reklamy.</span></label>}
        {error && <p role="alert">{error}</p>}
        <button className="wine-button" disabled={busy}><MusicalNoteIcon />{admin ? (audioOnly ? (busy ? "Tworzę piosenkę…" : "Utwórz piosenkę (MP3)") : busy ? "Tworzę film…" : "Utwórz film bez płatności") : busy ? "Tworzę piosenkę…" : "Stwórz piosenkę"}</button>
      </>}
    </div>;

  if (sheet) {
    // The picture: the gift motif once chosen, before that the occasion; the dedication laid over it.
    const art = wizardArt({ step, motifStep: 5, occasion, customOccasion: customOccasion.trim(), motif, christmasPick, characters: subCard === "characters" || subCard === "styles" });
    const forWhom = known ? `dla ${known.genitive}` : shownName ? `dla: ${shownName}` : recipientType ? `dla ${RECIPIENT_GENITIVE[recipientType]}` : "";
    const ageNumber = Number(age);
    const motifText = isCharacter(motif) ? ENSEMBLES[motif as Ensemble]?.label ?? characters.find((m) => m.value === motif)?.label : shownMotifs.find((m) => m.value === motif)?.label;
    const chips = [admin && step > 4 && mood ? moodText : "", step > 5 || (step === SUMMARY && motif) ? motifText : ""].filter(Boolean);
    return <form ref={formRef} className="song-form wizard sheet-form" onSubmit={submit} data-step={step}>
      <div className="sw-top">
        <button type="button" className="sw-icon" onClick={back} disabled={!canGoBack} aria-label={editing ? "Wróć do podsumowania" : "Wstecz"}><ArrowLeftIcon /></button>
        <div className="sw-stage">{progress}<p>Krok {shownStep + 1} z {shownSteps.length} · {shownSteps[shownStep]}</p></div>
        <button type="button" className="sw-icon" onClick={onClose} aria-label="Zamknij kreator (wybory zostaną zapamiętane)"><XMarkIcon /></button>
      </div>
      <div className="sw-visual" data-mood={mood || undefined} aria-hidden="true">
        <ArtFade src={art} />
        <div className="sw-dedication">
          <p className="sw-occasion">{occasion ? occasionText : "Muzyczny prezent"}</p>
          <p className="sw-title">{forWhom ? `Piosenka ${forWhom}` : "Twoja piosenka"}</p>
          {!forWhom && <p className="sw-sub">z teledyskiem i osobistą dedykacją</p>}
          {sender.trim() && <p className="sw-from">{sender.trim()}</p>}
          {chips.length > 0 && <p className="sw-chips">{chips.map((c) => <span key={c}>{c}</span>)}</p>}
        </div>
        {ageNumber > 0 && <span className="sw-age"><b>{ageNumber}</b>{yearsWord(ageNumber)}</span>}
      </div>
      <div className="sw-panel" ref={panelRef}>{body}</div>
      {more && <button type="button" className="sw-more" aria-label="Przewiń w dół"
        onClick={() => panelRef.current?.scrollBy({ top: panelRef.current.clientHeight * 0.6, behavior: "smooth" })}><ChevronDownIcon /></button>}
    </form>;
  }

  return <form ref={formRef} className="song-form wizard" id="zamow" onSubmit={submit}>
    <h2><MusicalNoteIcon /> Stwórz swoją piosenkę</h2>
    {progress}
    {body}
    {canGoBack && <button type="button" className="wizard-back" onClick={back}>
      <ArrowLeftIcon /> {editing ? "Wróć do podsumowania" : "Wstecz"}
    </button>}
  </form>;
}

/** The wizard picture: a new one fades in over the one before. */
function ArtFade({ src }: { src: string }) {
  const [layers, setLayers] = useState<{ prev: string | null; cur: string }>({ prev: null, cur: src });
  if (layers.cur !== src) setLayers({ prev: layers.cur, cur: src });
  return <>
    {layers.prev && <Image key={layers.prev} className="sw-art" src={layers.prev} alt="" fill sizes="(min-width: 900px) 520px, 100vw" />}
    <Image key={layers.cur} className="sw-art sw-art-in" src={layers.cur} alt="" fill sizes="(min-width: 900px) 520px, 100vw" priority />
  </>;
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
  return <button className="wine-button step-button wizard-next">Dalej</button>;
}
