/**
 * Where a customer came from, read once from the page they entered the site on (address and
 * referrer, kept in memory only) and sent with the order form. Nothing is stored in the
 * browser, so no cookie consent is needed for it.
 */

export interface EntryInfo {
  /** Query string of the first page, e.g. "?utm_source=facebook&fbclid=…". */
  search?: string;
  /** document.referrer of the first page. */
  referrer?: string;
  /** Path of the first page, e.g. "/" or "/faq". */
  landing?: string;
}

export interface Visitor {
  ip?: string;
  userAgent?: string;
  /** "facebook", "google", "tiktok", "instagram", "youtube", "email", other site host, or "bezpośrednio". */
  source: string;
  /** "reklama" (paid click), "organicznie", "link" or the utm_medium. */
  medium?: string;
  campaign?: string;
  /** Host of the referring site, e.g. "l.facebook.com". */
  referrer?: string;
  landing?: string;
  /** The customer accepted marketing cookies (then the purchase is also reported to Meta from the server). */
  marketing?: boolean;
  /** Meta click id ("fb.1.<ms>.<fbclid>") and browser id (_fbp), to match the purchase to the ad. */
  fbc?: string;
  fbp?: string;
  /** UTM tags of the entry page as they were ("campaign": "stolatci_de_pl"…). */
  utm?: Record<string, string>;
  /** Google Ads click ids of the entry page, to upload the purchase as a conversion when the browser lost it. */
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
}

/** Google Ads click ids from a query string (only well-formed ones). */
export function googleClickIds(search: string | undefined): Pick<Visitor, "gclid" | "gbraid" | "wbraid"> {
  const params = new URLSearchParams(search ?? "");
  const id = (key: string) => {
    const v = params.get(key)?.trim();
    return v && /^[\w-]{10,300}$/.test(v) ? v : undefined;
  };
  return { gclid: id("gclid"), gbraid: id("gbraid"), wbraid: id("wbraid") };
}

/** Meta's click id: the _fbc cookie, or one made from the fbclid of the first page. */
export function metaClickId(fbcCookie: string | undefined, entrySearch: string | undefined, now = Date.now()): string | undefined {
  if (fbcCookie && /^fb\.\d\.\d+\.[\w-]+$/.test(fbcCookie)) return fbcCookie.slice(0, 300);
  const fbclid = new URLSearchParams(entrySearch ?? "").get("fbclid")?.trim();
  return fbclid && /^[\w-]{10,300}$/.test(fbclid) ? `fb.1.${now}.${fbclid}` : undefined;
}

const KNOWN: Array<[RegExp, string]> = [
  [/(^|\.)(facebook|fb)\.(com|me)$|^l\.facebook\.com$|^m\.facebook\.com$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)(wp\.pl|onet\.pl|o2\.pl|interia\.pl|gmail\.com|outlook\.com|mail\.google\.com)$/, "email"],
];

const clip = (v: string | null | undefined, n = 120) => (v ? v.replace(/[\u0000-\u001f]/g, "").trim().slice(0, n) || undefined : undefined);

function host(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return undefined;
  }
}

/** Source of an order from its entry page; our own site as referrer counts as direct. */
export function parseEntry(entry: EntryInfo | undefined, ownHost?: string): Omit<Visitor, "ip" | "userAgent"> {
  const params = new URLSearchParams(entry?.search ?? "");
  const ref = host(entry?.referrer);
  const external = ref && ref !== ownHost?.replace(/^www\./, "") ? ref : undefined;
  const fromRef = external ? KNOWN.find(([re]) => re.test(external))?.[1] ?? external : undefined;
  const utmSource = clip(params.get("utm_source"), 60)?.toLowerCase();
  const clickSource = params.has("fbclid") ? "facebook" : params.has("gclid") || params.has("gbraid") || params.has("wbraid") ? "google"
    : params.has("ttclid") ? "tiktok" : undefined;
  const source = utmSource ?? clickSource ?? fromRef ?? "bezpośrednio";
  const paid = params.has("gclid") || params.has("gbraid") || params.has("wbraid") || params.has("ttclid")
    || /^(cpc|ppc|paid|paidsocial|paid_social|ads?)$/i.test(params.get("utm_medium") ?? "");
  const medium = clip(params.get("utm_medium"), 60) ?? (paid ? "reklama" : params.has("fbclid") ? "link" : fromRef ? "organicznie" : undefined);
  return {
    source,
    medium,
    campaign: clip(params.get("utm_campaign"), 100),
    referrer: external,
    landing: clip(entry?.landing, 120),
    ...googleClickIds(entry?.search),
  };
}

/** Short label for the admin panel, e.g. "facebook · reklama · lato2026". */
export function sourceLabel(v?: Pick<Visitor, "source" | "medium" | "campaign">): string {
  if (!v) return "nieznane";
  return [v.source, v.medium, v.campaign].filter(Boolean).join(" · ");
}
