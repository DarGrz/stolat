/**
 * Builds src/lib/namedays/calendar.json: for every day of the year the names celebrating that
 * day (Polish Wikipedia day pages, "Imieniny obchodzą") with how many living people bear each one
 * as their first name (PESEL lists from dane.gov.pl, dataset 1667).
 *
 *   node scripts/build-nameday-calendar.mjs <male.tsv> <female.tsv>
 *
 * The TSVs are the two "imię pierwsze" spreadsheets saved as tab-separated text
 * (columns: name, sex, count).
 */
import fs from "node:fs";

const [maleTsv, femaleTsv] = process.argv.slice(2);
if (!maleTsv || !femaleTsv) { console.error("usage: build-nameday-calendar.mjs male.tsv female.tsv"); process.exit(1); }

const readCounts = (file) => new Map(fs.readFileSync(file, "utf8").split("\n").slice(1)
  .map((l) => l.split("\t")).filter((c) => c.length >= 3).map(([n, , c]) => [n.trim().toLocaleUpperCase("pl-PL"), Number(c)]));
const male = readCounts(maleTsv);
const female = readCounts(femaleTsv);

const MONTHS = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function namesOn(day, month) {
  const title = `${day} ${MONTHS[month]}`;
  const url = `https://pl.wikipedia.org/w/index.php?title=${encodeURIComponent(title)}&action=raw`;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": "stolatci-nameday-builder/1.0" } });
    if (res.ok) {
      const line = (await res.text()).split("\n").find((l) => /\[\[[Ii]mieniny/.test(l) && /obchodz/.test(l));
      if (!line) throw new Error(`no name days on ${title}`);
      const body = line.slice(line.indexOf("obchodzą"));
      const names = [...body.matchAll(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g)].map((m) => m[1].trim())
        .filter((n) => /^[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż]+$/.test(n) && n !== "Imieniny");
      return [...new Set(names)];
    }
    if (attempt > 4) throw new Error(`${title}: HTTP ${res.status}`);
    await sleep(2000 * (attempt + 1));
  }
}

const calendar = {};
for (let m = 0; m < 12; m++) {
  for (let d = 1; d <= DAYS[m]; d++) {
    const key = `${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const names = await namesOn(d, m);
    const entry = (n, map) => ({ name: n, count: map.get(n.toLocaleUpperCase("pl-PL")) ?? 0 });
    const both = names.map((n) => {
      const mc = male.get(n.toLocaleUpperCase("pl-PL")) ?? 0;
      const fc = female.get(n.toLocaleUpperCase("pl-PL")) ?? 0;
      return { n, mc, fc };
    });
    calendar[key] = {
      male: both.filter((x) => x.mc > 0 && x.mc >= x.fc).map((x) => entry(x.n, male)).sort((a, b) => b.count - a.count),
      female: both.filter((x) => x.fc > 0 && x.fc > x.mc).map((x) => entry(x.n, female)).sort((a, b) => b.count - a.count),
    };
    process.stdout.write(`${key} `);
    await sleep(150);
  }
}
fs.writeFileSync(new URL("../src/lib/namedays/calendar.json", import.meta.url), JSON.stringify(calendar));
console.log("\nzapisano src/lib/namedays/calendar.json");
