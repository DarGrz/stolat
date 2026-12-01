/**
 * Polish profanity detector for customer text and generated lyrics. Catches inflected and
 * prefixed forms (wypierdalać, zajebisty), diacritics left out (gowno), digit/symbol swaps
 * (kurw4, k@rwa), dots or spaces inside a word (k.u.r.w.a, k u r w a) and masked letters
 * (k*rwa, ch#j). Deliberately leaves out words with innocent meanings (suka, pedał, ciotka).
 */

const STEMS: RegExp[] = [
  /^(?:od|po|s|wy|za|roz|prze|na|do|u|w|o)?kurw/,
  /^(?:od|po|wy|za|roz|prze|na|do|u|o)?(?:ch|h)uj(?!ar)/,
  /^(?:od|po|s|wy|za|roz|prze|na|do|u|w|ws|o|ob)?pi[eo]rd[oa]l/,
  /^(?:od|po|s|wy|za|roz|prze|na|do|u|w|o|ob|z)?jeb/,
  /^(?:od|po|s|wy|za|roz|prze|na|do|u|w|o)?pizd/,
  /^kutas/,
  /^fiut/,
  /^cwel/,
  /^dziwk/,
  /^skurw/,
  /^gown/,
  /^(?:o|wy|za|ze|po|roz|prze|na|u)?sra(?:c|m|sz|my|cie|ja|j|l|la|li|ly|nie|nia|ka)$/,
  /^dup(?:a|e|y|ie|om|ami|ach|ka|ke|ki|ko|eczk\w*|sk\w*)$/,
  /^cip(?:a|e|y|ie|ka|ke|ki|ko|ach|om)$/,
  /^ruch(?:ac|am|asz|aj|ala|al|ali|ane|anie|any)$/,
];

/** Full words used to resolve masked tokens such as k*rwa or ch#j. */
const DICTIONARY = [
  "kurwa", "kurwy", "kurwe", "kurwo", "kurwie", "kurewski", "chuj", "chuja", "chuje", "chujowy", "huj",
  "jebac", "jebany", "jebana", "jebie", "jebnij", "pierdolic", "pierdole", "pierdolony", "pizda", "pizdy",
  "kutas", "fiut", "cwel", "dziwka", "gowno", "srac", "dupa", "dupe", "cipa", "zajebisty", "spierdalaj",
];

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "l" };
const MASK = /[*#_?%]/;

function plain(s: string): string {
  return s
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function canonical(token: string): string {
  return [...plain(token)].map((ch) => LEET[ch] ?? ch).join("").replace(/[^a-z*#_?%]/g, "");
}

function matchesStem(word: string): boolean {
  return word.length >= 3 && STEMS.some((re) => re.test(word));
}

function matchesMasked(token: string): boolean {
  if (!MASK.test(token) || token.replace(/[*#_?%]/g, "").length < 2) return false;
  const re = new RegExp(`^${token.replace(/[*#_?%]/g, "[a-z]")}$`);
  return DICTIONARY.some((w) => re.test(w));
}

/** The offending words found in the text (empty when it is clean). */
export function findProfanity(text: string | undefined | null): string[] {
  if (!text) return [];
  const found = new Set<string>();
  const raw = text.split(/\s+/).filter(Boolean);
  const check = (original: string, token: string) => {
    if (!token) return;
    if (matchesStem(token.replace(/[*#_?%]/g, "")) || matchesMasked(token)) found.add(original);
  };
  for (const t of raw) {
    check(t, canonical(t));
    // "@" or "$" may also stand for a hidden letter (k@rwa).
    if (/[@$]/.test(t)) check(t, plain(t).replace(/[@$]/g, "*").replace(/[^a-z*#_?%]/g, ""));
  }
  // Letters spelled out with spaces: "k u r w a".
  for (let i = 0; i < raw.length; i++) {
    let j = i;
    let joined = "";
    while (j < raw.length && canonical(raw[j]).length === 1) joined += canonical(raw[j++]);
    if (joined.length >= 3) check(raw.slice(i, j).join(" "), joined);
    if (j > i) i = j - 1;
  }
  return [...found];
}

export function hasProfanity(text: string | undefined | null): boolean {
  return findProfanity(text).length > 0;
}
