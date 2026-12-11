import { POLISH_NAMES, type NameGender, type PolishName } from "./polish-names";
import type { RecipientType } from "@/types/order";

export type { NameGender, PolishName };

/** "Krzyśka", "krzyska" and "KRZYŚKA" all become "krzyska". */
export function nameKey(value: string): string {
  return value.trim().toLocaleLowerCase("pl-PL").replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
}

type Hit = { name: PolishName; form: 0 | 1 | 2 };
const INDEX = new Map<string, Hit[]>();
for (const name of POLISH_NAMES) {
  [name.nominative, name.genitive, name.vocative].forEach((form, i) => {
    const key = nameKey(form);
    const hits = INDEX.get(key) ?? [];
    if (!hits.some((h) => h.name === name)) hits.push({ name, form: i as 0 | 1 | 2 });
    INDEX.set(key, hits);
  });
}

const FEMALE_TYPES: readonly RecipientType[] = ["partnerka", "zona", "mama", "babcia", "przyjaciolka", "corka", "siostra"];

/** "Inna bliska osoba" (no type): the gender from the name, like Polish names ending in -a. */
export function genderOfName(name: string): NameGender {
  return /a$/i.test(name.trim()) ? "female" : "male";
}

export function genderOf(type: RecipientType): NameGender {
  return FEMALE_TYPES.includes(type) ? "female" : "male";
}

/**
 * Finds a single first name typed in any of its forms, with or without Polish letters
 * ("Krzyśka", "krzyska" → Krzysiek). Only names of the chosen gender count; a name typed as
 * itself wins over another name's inflected form. A name of the other gender typed as itself
 * still counts ("Janusz" for a wife is still Janusz → "dla Janusza"). Null when the name is not
 * in the table.
 */
export function lookupName(input: string, gender: NameGender): PolishName | null {
  const all = INDEX.get(nameKey(input)) ?? [];
  const hits = all.filter((h) => h.name.gender === gender);
  if (hits.length) return [...hits].sort((a, b) => a.form - b.form)[0].name;
  return all.find((h) => h.form === 0)?.name ?? null;
}

/**
 * "od kogo" for the sender typed as one first name: the name's genitive whether it was typed as
 * itself ("Jarek") or already in the genitive ("Jarka" → Jarka, never "Jarki"). A name typed as
 * itself wins. Null for anything else (several words, unknown names): the model inflects those.
 */
export function senderGenitive(input: string | undefined): string | null {
  const typed = input?.trim();
  if (!typed || /\s/.test(typed)) return null;
  const all = INDEX.get(nameKey(typed)) ?? [];
  return (all.find((h) => h.form === 0) ?? all.find((h) => h.form === 1))?.name.genitive ?? null;
}
