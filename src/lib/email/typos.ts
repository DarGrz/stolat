/**
 * Spots a mistyped e-mail domain ("gmial.com", "wp.pl.pl", "gmail.pl") and suggests the right
 * address. Runs in the browser and on the server; a suggestion only, never a block.
 */

/** Mailboxes our customers use (Polish providers first). */
const KNOWN_DOMAINS = [
  "gmail.com", "wp.pl", "o2.pl", "onet.pl", "interia.pl", "op.pl", "poczta.onet.pl", "onet.eu", "vp.pl",
  "interia.eu", "poczta.fm", "tlen.pl", "gazeta.pl", "buziaczek.pl", "autograf.pl", "int.pl", "spoko.pl",
  "go2.pl", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "icloud.com", "me.com", "proton.me",
  "protonmail.com", "googlemail.com", "outlook.pl", "aol.com", "gmx.com", "gmx.net",
];
const KNOWN = new Set(KNOWN_DOMAINS);

/** Wrong endings Levenshtein alone would miss (too far, or another real domain). */
const FIXES: Record<string, string> = {
  "gmail.pl": "gmail.com", "gmail.com.pl": "gmail.com", "gmail.co": "gmail.com", "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com", "gmail.con": "gmail.com", "gmail.comm": "gmail.com", "gmail.c": "gmail.com",
  "gmail": "gmail.com", "g.mail.com": "gmail.com", "gamil.pl": "gmail.com",
  "wp.com": "wp.pl", "wp.p": "wp.pl", "wp": "wp.pl", "wppl": "wp.pl",
  "o2.com": "o2.pl", "o2": "o2.pl", "onet.com": "onet.pl", "onet": "onet.pl", "onet.p": "onet.pl",
  "interia.com": "interia.pl", "interia": "interia.pl", "op.com": "op.pl",
  "hotmail.pl": "hotmail.com", "yahoo.pl": "yahoo.com", "icloud.pl": "icloud.com", "outlook.con": "outlook.com",
};

/** Edit distance with swapped neighbours counting once ("gmial" → "gmail" is 1). */
function distance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}

/** The domain this one was probably meant to be, or null when it looks right (or unknown). */
export function suggestDomain(domain: string): string | null {
  let d = domain.trim().toLowerCase().replace(/^\.+|\.+$/g, "").replace(/,/g, ".").replace(/\.{2,}/g, ".");
  // "wp.pl.pl", "gmail.com.com": the ending typed twice.
  d = d.replace(/(\.[a-z]{2,3})\1+$/, "$1");
  if (KNOWN.has(d)) return d === domain.toLowerCase() ? null : d;
  if (FIXES[d]) return FIXES[d]!;
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const known of KNOWN_DOMAINS) {
    const dist = distance(d, known);
    if (dist < bestDistance) { best = known; bestDistance = dist; }
  }
  // Short domains (wp.pl, o2.pl) are only one letter from other real ones: allow one edit there.
  const allowed = (best?.length ?? 0) <= 6 ? 1 : 2;
  if (best && bestDistance > 0 && bestDistance <= allowed) return best;
  // The provider's name misspelt and the ending changed too ("gmajl.pl" → gmail.com).
  const name = d.split(".")[0] ?? "";
  if (name.length >= 4) {
    for (const known of KNOWN_DOMAINS) {
      const knownName = known.split(".")[0]!;
      if (knownName.length >= 4 && distance(name, knownName) === 1) return known;
    }
  }
  return null;
}

/** The whole address with the domain fixed ("jan@gmial.com" → "jan@gmail.com"), or null. */
export function suggestEmail(email: string): string | null {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf("@");
  if (at < 1 || at === trimmed.length - 1) return null;
  const fixed = suggestDomain(trimmed.slice(at + 1));
  return fixed ? `${trimmed.slice(0, at)}@${fixed}` : null;
}
