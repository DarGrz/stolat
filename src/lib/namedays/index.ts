import { lookupName } from "@/lib/names";
import calendarData from "./calendar.json";

/**
 * "Dziś imieniny": the two most popular male and two most popular female names celebrating
 * each day. calendar.json (scripts/build-nameday-calendar.mjs) lists every name of every day
 * with the number of living people bearing it (PESEL). Popular names have many name days
 * (Jan over 100), so:
 * - a name in MAIN_DAYS is picked on its customary main day(s), elsewhere only to fill a day
 *   that would otherwise have fewer than two names (and not within REPEAT_GAP_DAYS);
 * - any other name is not picked again within REPEAT_GAP_DAYS, unless the day has nothing else;
 * - names rarer than MIN_PEOPLE are skipped (a day may then have fewer than 2 names, or none).
 */

export type NamedayGender = "male" | "female";
export interface NamedayName { name: string; count: number }
type Calendar = Record<string, Record<NamedayGender, NamedayName[]>>;
const CALENDAR = calendarData as Calendar;

export const MIN_PEOPLE = 2000;
export const REPEAT_GAP_DAYS = 30;
export const PER_GENDER = 2;

/** Customary main name days (MM-DD) of the most popular names. */
export const MAIN_DAYS: Record<string, string[]> = {
  // male
  Piotr: ["06-29"], Paweł: ["06-29"], Jan: ["06-24"], Krzysztof: ["07-25"], Jakub: ["07-25"],
  Andrzej: ["11-30"], Tomasz: ["12-21"], Michał: ["09-29"], Rafał: ["09-29"], Marcin: ["11-11"],
  Marek: ["04-25"], Grzegorz: ["03-12"], Józef: ["03-19"], Łukasz: ["10-18"], Adam: ["12-24"],
  Jerzy: ["04-23"], Wojciech: ["04-23"], Stanisław: ["05-08"], Mateusz: ["09-21"], Kazimierz: ["03-04"],
  Mikołaj: ["12-06"], Szymon: ["10-28"], Tadeusz: ["10-28"], Antoni: ["06-13"], Franciszek: ["10-04"],
  Jacek: ["08-17"], Bartłomiej: ["08-24"], Szczepan: ["12-26"], Sylwester: ["12-31"], Walenty: ["02-14"],
  Florian: ["05-04"], Kacper: ["01-06"], Ignacy: ["07-31"], Zbigniew: ["03-17"], Wawrzyniec: ["08-10"],
  Kamil: ["07-14"], Dawid: ["12-29"], Maciej: ["02-24"], Sebastian: ["01-20"], Damian: ["09-26"],
  Mariusz: ["01-19"], Ryszard: ["04-03"], Dominik: ["08-08"], Hubert: ["11-03"], Karol: ["11-04"],
  Patryk: ["03-17"], Igor: ["06-05"], Aleksander: ["02-26"], Mieczysław: ["01-01"],
  // female
  Anna: ["07-26"], Hanna: ["07-26"], Maria: ["08-15", "09-12"], Katarzyna: ["11-25"], Małgorzata: ["07-20"],
  Barbara: ["12-04"], Agnieszka: ["01-21"], Krystyna: ["07-24"], Kinga: ["07-24"], Elżbieta: ["11-19"],
  Ewa: ["12-24"], Zofia: ["05-15"], Dorota: ["02-06"], Joanna: ["05-30"], Magdalena: ["07-22"],
  Monika: ["08-27"], Teresa: ["10-15"], Jadwiga: ["10-16"], Julia: ["05-22"], Zuzanna: ["08-11"],
  Helena: ["08-18"], Marta: ["07-29"], Agata: ["02-05"], Łucja: ["12-13"], Cecylia: ["11-22"],
  Urszula: ["10-21"], Genowefa: ["01-03"], Stanisława: ["05-08"], Iwona: ["05-19"], Paulina: ["06-22"],
  Karolina: ["11-04"], Patrycja: ["03-17"], Edyta: ["09-16"], Martyna: ["01-30"], Józefa: ["03-19"],
};

const KEYS = Object.keys(CALENDAR);
let schedule: Map<string, Record<NamedayGender, NamedayName[]>> | null = null;

/** Picks for every day of the year (computed once; two passes so December repeats reach January). */
function buildSchedule() {
  const out = new Map<string, Record<NamedayGender, NamedayName[]>>();
  const last = new Map<string, number>();
  for (let pass = 0; pass < 2; pass++) {
    KEYS.forEach((key, i) => {
      const day = pass * KEYS.length + i;
      const pick = { male: [] as NamedayName[], female: [] as NamedayName[] };
      for (const g of ["male", "female"] as const) {
        const allowed = CALENDAR[key][g].filter((n) => n.count >= MIN_PEOPLE && (MAIN_DAYS[n.name]?.includes(key) ?? true));
        const fresh = allowed.filter((n) => MAIN_DAYS[n.name] || day - (last.get(`${g}:${n.name}`) ?? -Infinity) >= REPEAT_GAP_DAYS);
        // Popular names also celebrate on days other than their main one (Maria on 64 days):
        // they fill a day that has nothing else, if not shown in the last REPEAT_GAP_DAYS.
        const popular = CALENDAR[key][g].filter((n) => n.count >= MIN_PEOPLE && MAIN_DAYS[n.name] && !MAIN_DAYS[n.name].includes(key)
          && day - (last.get(`${g}:${n.name}`) ?? -Infinity) >= REPEAT_GAP_DAYS);
        // Fresh names first, then a name seen lately, then a popular name outside its main day.
        pick[g] = [...fresh, ...allowed.filter((n) => !fresh.includes(n)), ...popular].slice(0, PER_GENDER);
        for (const n of pick[g]) last.set(`${g}:${n.name}`, day);
      }
      if (pass === 1) out.set(key, pick);
    });
  }
  return out;
}

/** "MM-DD" of a date in Warsaw. */
export function warsawDayKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return `${parts.find((p) => p.type === "month")!.value}-${parts.find((p) => p.type === "day")!.value}`;
}

/** The day's names: up to two male and two female, most popular first. */
export function namedayPicks(dayKey: string): Record<NamedayGender, NamedayName[]> {
  schedule ??= buildSchedule();
  return schedule.get(dayKey) ?? { male: [], female: [] };
}

/**
 * "jakąś Barbarę" / "jakiegoś Krzysztofa": the accusative after "Znasz…". Names ending in -a take
 * -ę (Barbarę, Kubę); other male names take the genitive (names table, else +a); other female
 * names stay as they are.
 */
export function knowQuestion(name: string, gender: NamedayGender): string {
  if (gender === "male") {
    const known = lookupName(name, "male");
    const acc = name.endsWith("a") ? `${name.slice(0, -1)}ę` : known?.nominative === name ? known.genitive : /[eiouy]$/.test(name) ? name : `${name}a`;
    return `Znasz jakiegoś ${acc}?`;
  }
  const acc = name.endsWith("a") ? `${name.slice(0, -1)}ę` : name;
  return `Znasz jakąś ${acc}?`;
}

const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
/** "4 grudnia" from "12-04". */
export function dayLabel(dayKey: string): string {
  const [m, d] = dayKey.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
