"use client";

import { useRef, useState, type ReactNode } from "react";
import { CameraIcon, HeartIcon, UserIcon, UserPlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { PhotoCompanion } from "@/types/order";

/** A face found by /api/photo: x, y, width, height as fractions of the photo. */
export interface PhotoFaceBox { box: [number, number, number, number]; small: boolean }

/** A checked upload and the face the customer pointed at (face -1: not chosen yet). */
export interface PhotoPick { id: string; url: string; width: number; height: number; faces: PhotoFaceBox[]; face: number }

/** "Karta ze zdjęcia" in the form: the recipient's photo, who stands next to them, and the consent. */
export interface PhotoChoice { recipient?: PhotoPick; companion: PhotoCompanion; self?: PhotoPick; consent: boolean }

export const NO_PHOTO: PhotoChoice = { companion: "none", consent: false };

/** Ready to send: a face for the recipient (and for the customer, when they are on the card), and the consent. */
export function photoComplete(p: PhotoChoice): boolean {
  const picked = (x?: PhotoPick) => Boolean(x && x.face >= 0 && x.faces[x.face] && !x.faces[x.face]!.small);
  return picked(p.recipient) && (p.companion !== "self" || picked(p.self)) && p.consent;
}

/** What the order sends (null without a photo). */
export function photoPayload(p: PhotoChoice) {
  if (!p.recipient || !photoComplete(p)) return undefined;
  return {
    recipient: { id: p.recipient.id, face: p.recipient.face },
    companion: p.companion,
    self: p.companion === "self" && p.self ? { id: p.self.id, face: p.self.face } : undefined,
    consent: true as const,
  };
}

const MAX_SIDE = 1600;

/** The photo upright and scaled down in the browser (phones make 5–10 MB pictures), as JPEG. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/jpeg", 0.88));
}

async function uploadPhoto(file: File): Promise<PhotoPick> {
  let blob: Blob;
  try {
    blob = await shrink(file);
  } catch {
    throw new Error("Nie udało się otworzyć tego zdjęcia. Wybierz zdjęcie JPG lub PNG.");
  }
  const res = await fetch("/api/photo", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body: blob });
  const data = await res.json().catch(() => ({})) as { id?: string; faces?: PhotoFaceBox[]; width?: number; height?: number; error?: string };
  if (!res.ok || !data.id || !data.faces?.length) throw new Error(data.error || "Nie udało się sprawdzić zdjęcia. Spróbuj ponownie.");
  const usable = data.faces.filter((f) => !f.small);
  // One face (or one big enough): chosen at once.
  const face = data.faces.length === 1 || usable.length === 1 ? data.faces.indexOf(usable[0] ?? data.faces[0]!) : -1;
  return { id: data.id, url: URL.createObjectURL(blob), width: data.width ?? 1, height: data.height ?? 1, faces: data.faces, face };
}

/** The chosen face, cut out of the photo for a small round preview. */
function FaceThumb({ pick, size = 72 }: { pick: PhotoPick; size?: number }) {
  const f = pick.faces[pick.face];
  if (!f) return null;
  const [x, y, w, h] = f.box;
  const fw = w * pick.width, fh = h * pick.height;
  const side = Math.max(fw, fh) * 1.7;
  const scale = size / side;
  return <span className="photo-thumb" style={{ width: size, height: size }} aria-hidden="true">
    {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
    <img src={pick.url} alt="" style={{ width: pick.width * scale, height: pick.height * scale, left: -(x * pick.width + fw / 2 - side / 2) * scale, top: -(y * pick.height + fh / 2 - side / 2) * scale }} />
  </span>;
}

/** Choosing a photo, the check, and pointing at the right face. */
function PhotoUpload({ pick, onPick, who, button }: { pick?: PhotoPick; onPick: (p: PhotoPick | undefined) => void; who: string; button: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function choose(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onPick(await uploadPhoto(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Nie udało się dodać zdjęcia.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  const choosing = pick && pick.face < 0;
  return <div className="photo-upload">
    <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void choose(e.target.files?.[0])} />
    {busy ? <p className="photo-busy" role="status"><span className="photo-spinner" aria-hidden="true" />Sprawdzamy zdjęcie…</p>
    : choosing ? <>
      <p className="photo-question">Kliknij twarz: <b>{who}</b></p>
      <div className="photo-faces">
        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL */}
        <img src={pick.url} alt="Twoje zdjęcie" />
        {pick.faces.map((f, i) => <button type="button" key={i} disabled={f.small} title={f.small ? "Ta twarz jest za mała" : undefined}
          aria-label={f.small ? `Twarz ${i + 1} (za mała)` : `To jest ta osoba (twarz ${i + 1})`}
          style={{ left: `${f.box[0] * 100}%`, top: `${f.box[1] * 100}%`, width: `${f.box[2] * 100}%`, height: `${f.box[3] * 100}%` }}
          onClick={() => onPick({ ...pick, face: i })} />)}
      </div>
      {pick.faces.every((f) => f.small) && <p role="alert" className="photo-error">Twarze na tym zdjęciu są za małe. Wybierz zdjęcie, na którym osoba jest bliżej.</p>}
      <button type="button" className="photo-link" onClick={() => input.current?.click()}>Wybierz inne zdjęcie</button>
    </>
    : pick ? <div className="photo-chosen">
      <FaceThumb pick={pick} />
      <span><b>{who}</b><small>Zdjęcie sprawdzone</small></span>
      <button type="button" className="photo-link" onClick={() => input.current?.click()}>Zmień</button>
      <button type="button" className="photo-remove" aria-label="Usuń zdjęcie" onClick={() => onPick(undefined)}><XMarkIcon /></button>
    </div>
    : <button type="button" className="photo-add" onClick={() => input.current?.click()}><CameraIcon />{button}</button>}
    {error && <p role="alert" className="photo-error">{error}</p>}
  </div>;
}

/**
 * "Teledysk z Twoich zdjęć", the card behind its tile in the gift step: the main selling point of
 * the form. No price here (it shows in the summary); the customer adds the recipient's photo,
 * then chooses who is next to them.
 */
export function PhotoStep({ value, onChange, name, genitive, female, onSkip, skipLabel = "Wróć do prezentów", sender, invented = false }: {
  value: PhotoChoice; onChange: (v: PhotoChoice) => void;
  /** "Ania"; "Ani". */
  name: string; genitive: string; female: boolean;
  onSkip: () => void;
  /** The link back ("Wróć do podsumowania" when opened from the summary). */
  skipLabel?: string;
  /** The sender's single first name ("Paweł"): their tile says it instead of "Ty". */
  sender?: string;
  /** An invented beautiful woman or handsome man next to them (admin panel only, from 2026-12-11). */
  invented?: boolean;
}) {
  const set = (patch: Partial<PhotoChoice>) => onChange({ ...value, ...patch });
  const companions: Array<{ value: PhotoCompanion; label: string; Icon: typeof UserIcon }> = [
    { value: "self", label: `${sender || "Ty"} – dodaj swoje zdjęcie`, Icon: UserPlusIcon },
    ...(invented ? [
      { value: "woman" as const, label: "Piękna kobieta", Icon: HeartIcon },
      { value: "man" as const, label: "Przystojny mężczyzna", Icon: UserIcon },
    ] : []),
    { value: "none", label: `Nikt, tylko ${name}`, Icon: CameraIcon },
  ];
  const ready = photoComplete(value);
  return <fieldset className="photo-step">
    <legend>{name ? `${name} w teledysku?` : "Jubilat w teledysku?"}</legend>
    <p className="photo-lead">Dodaj zdjęcie {genitive}, a {female ? "ona" : "on"} pojawi się na karcie i w teledysku: z tortem, balonami i uśmiechem. Taki prezent zapamięta się na lata.</p>
    <PhotoUpload pick={value.recipient} who={name || "jubilat"} button={<>Dodaj zdjęcie {genitive}</>}
      onPick={(recipient) => set({ recipient })} />
    {value.recipient && value.recipient.face >= 0 && <>
      <p className="photo-question">Kto będzie na karcie obok {genitive}?</p>
      <div className="occasions photo-companions">
        {companions.map(({ value: v, label, Icon }) => <button type="button" key={v} aria-pressed={value.companion === v}
          onClick={() => set({ companion: v })}><span><Icon />{label}</span></button>)}
      </div>
      {value.companion === "self" && <PhotoUpload pick={value.self} who="Ty" button="Dodaj swoje zdjęcie" onPick={(self) => set({ self })} />}
      {(value.companion === "woman" || value.companion === "man") && <p className="photo-hint">Tę osobę narysujemy specjalnie dla Was – nie istnieje naprawdę.</p>}
      <label className="consent photo-consent"><input type="checkbox" checked={value.consent} onChange={(e) => set({ consent: e.target.checked })} />
        <span>Osoby na zdjęciach są dorosłe i zgodziły się na użycie swojego wizerunku na karcie i w teledysku. Film ze zdjęciem dostaniesz tylko Ty – nie publikujemy go nigdzie, a zdjęcia usuwamy po 10 dniach.</span></label>
    </>}
    {!value.recipient && <p className="photo-hint">Najlepiej zdjęcie, na którym dobrze widać twarz. Tylko osoby dorosłe.</p>}
    {value.recipient
      ? <button className="wine-button step-button" disabled={!ready}>Dalej</button>
      : <button type="button" className="photo-skip" onClick={onSkip}>{skipLabel}</button>}
  </fieldset>;
}
