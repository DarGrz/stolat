/** Short Polish connectors kept lowercase inside names, e.g. "Ania i Tomek", "Kasia z Bartkiem". */
const LOWERCASE_CONNECTORS = new Set(["i", "a", "z", "ze", "oraz", "od", "dla", "w"]);

/**
 * Capitalizes the first letter of each word in a name, leaving the rest as typed
 * (so "McDonald" or "DJ" stay intact). Connectors stay lowercase except at the start.
 * Safe to run on every keystroke: it never trims or removes characters.
 */
export function capitalizeName(value: string): string {
  let wordIndex = 0;
  return value.replace(/(^|[\s-])(\p{L})(\p{L}*)/gu, (match, sep: string, first: string, rest: string) => {
    const word = first + rest;
    const isFirst = wordIndex++ === 0;
    if (!isFirst && sep !== "-" && LOWERCASE_CONNECTORS.has(word.toLowerCase())) {
      return sep + word.toLowerCase();
    }
    return sep + first.toLocaleUpperCase("pl-PL") + rest;
  });
}

/** Uppercases only the first letter (for free-form fields like "od całej ekipy"). */
export function capitalizeFirst(value: string): string {
  return value.replace(/^(\s*)(\p{L})/u, (_m, ws: string, ch: string) => ws + ch.toLocaleUpperCase("pl-PL"));
}
