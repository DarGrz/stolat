"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { nameKey } from "@/lib/names";
import { RedoOrderForm } from "@/components/admin/RedoOrderForm";
import { formatPricePln } from "@/lib/config";
import { eligibleForFacebook } from "@/lib/facebook-publication";
import { COMPANION_LABELS, type OrderRecord } from "@/types/order";
import { sourceLabel } from "@/lib/attribution";
import { inMarket, MARKET_LABELS, MARKETS, STATUS_LABELS, type Market } from "@/lib/market/country";
import { redirectIfSessionExpired } from "@/lib/admin/session-expired";
import type { FacebookPublication } from "@/workflows/production/facebook";
import { ENSEMBLES } from "@/lib/ensembles";

const SOCIAL_LABELS: Record<FacebookPublication["kind"], { name: string; target: string }> = {
  video: { name: "Facebook film", target: "Facebooka" },
  reel: { name: "Facebook rolka", target: "Facebooka" },
  instagram: { name: "Instagram rolka", target: "Instagrama" },
  tiktok: { name: "TikTok", target: "TikToka" },
};

const STAGE_LABELS: Record<string, string> = {
  lyrics: "Tekst i muzyka",
  music: "Muzyka",
  graphic: "Grafika i klip",
  video: "Klip wideo",
  render: "Montaż",
  youtube: "YouTube",
  youtube_short: "YouTube Short",
  email: "E-mail do klienta",
};

/**
 * The stage to resume by default: the first piece of the film that is still missing
 * (so a failed e-mail suggests "E-mail do klienta", not a new clip).
 */
function suggestedStage(order: OrderRecord): string {
  const a = order.assets;
  if (!order.lyricsResult) return "lyrics";
  // The MP3 file is written by the montage; finished music is the completed Kie job.
  if (order.musicJob?.status !== "completed" && !a?.mp3) return "music";
  if (!a?.baseImage) return "graphic";
  if (!a?.scenes?.length) return "video";
  if (!a?.video16x9) return "render";
  if (order.allowPublicDistribution && !order.youtubeResult?.videoId) return "youtube";
  if (!order.emailSentAt) return "email";
  return "render";
}

function costSummary(order: OrderRecord): string {
  const items = order.costs?.items ?? [];
  if (items.length === 0) return "—";
  const by: Record<string, number> = {};
  for (const i of items) by[i.provider] = (by[i.provider] ?? 0) + i.usd;
  return Object.entries(by)
    .map(([p, usd]) => `${p} $${usd.toFixed(3)}`)
    .join(" · ");
}

/** Short device name from the browser's user agent. */
function deviceName(ua?: string): string | undefined {
  if (!ua) return undefined;
  const os = /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "inne";
  const app = /FBAN|FBAV|FB_IAB/.test(ua) ? " · apka Facebook" : /Instagram/.test(ua) ? " · apka Instagram" : /TikTok|musical_ly/i.test(ua) ? " · apka TikTok" : "";
  return os + app;
}

/** Country of the customer and where it comes from (IP, campaign, card, billing address, bank). */
function CountryInfo({ order }: { order: OrderRecord }) {
  const m = order.market;
  if (!m) return null;
  const sources = [
    m.ipCountry && `IP ${m.ipCountry}`,
    m.billingCountry && `adres ${m.billingCountry}`,
    m.cardCountry && `karta ${m.cardCountry}`,
    m.paymentCountry && `rachunek ${m.paymentCountry}`,
    m.campaignCountry && `kampania ${m.campaignCountry}`,
  ].filter(Boolean).join(", ");
  return (
    <div className={m.verificationStatus === "do_weryfikacji" ? "font-semibold text-amber-900" : ""}>
      Kraj: <span className="font-semibold">{m.customerCountry ?? "nieustalony"}</span>
      <span className="admin-muted"> · {m.verificationStatus ? STATUS_LABELS[m.verificationStatus] : "nieustalony"}{sources ? ` · ${sources}` : ""}</span>
      {(m.paymentProvider || m.paymentMethod) && <span className="admin-muted"> · {[m.paymentProvider, m.paymentMethod].filter(Boolean).join(" ")}</span>}
      {typeof m.vatAmount === "number" && <span className="admin-muted"> · VAT {m.vatCountry} {m.vatRate}% ({m.taxScheme})</span>}
    </div>
  );
}

/**
 * The customer's address with "zmień": a wrong address is changed (a delivered song goes again),
 * the form's address and the payer's (from the payment) when they differ, a bounce warning.
 */
function EmailInfo({ order, onChanged }: { order: OrderRecord; onChanged: (o: OrderRecord) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(order.email);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const payerDiffers = order.payerEmail && order.payerEmail.trim().toLowerCase() !== order.email.trim().toLowerCase();

  async function call(payload: Record<string, unknown>, okNote: (d: { resent?: boolean; resendError?: string }) => string) {
    setBusy(true); setNote("");
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/action`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json().catch(() => ({}))) as { error?: string; order?: OrderRecord; resent?: boolean; resendError?: string; suggestion?: string };
      if (!res.ok) { setNote(`Błąd: ${data.error ?? "nie udało się"}`); return; }
      if (data.order) onChanged(data.order);
      setEditing(false);
      setNote(okNote(data));
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-0.5">
      {!editing ? (
        <div className="wrap-anywhere">
          {order.email}{" "}
          <button type="button" className="admin-muted underline" onClick={() => { setEditing(true); setValue(order.email); setNote(""); }}>zmień</button>
        </div>
      ) : (
        <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => {
          e.preventDefault();
          if (!window.confirm(`Zmienić adres z ${order.email} na ${value.trim()}?${order.emailSentAt ? " Piosenka zostanie od razu wysłana na nowy adres." : ""}`)) return;
          void call({ action: "change_email", email: value }, (d) => d.resent ? "Zmieniono i wysłano ponownie." : d.resendError ? `Zmieniono, ale wysyłka nie wyszła: ${d.resendError}` : "Zmieniono (piosenka przyjdzie na nowy adres).");
        }}>
          <input type="email" value={value} onChange={(e) => setValue(e.target.value)} className="min-w-0 flex-1 rounded border border-[var(--line)] px-1.5 py-0.5" />
          <button type="submit" disabled={busy} className="admin-primary px-2 py-0.5">{busy ? "…" : "Zapisz"}</button>
          <button type="button" className="admin-muted underline" onClick={() => setEditing(false)}>anuluj</button>
        </form>
      )}
      {order.emailOriginal && <div className="admin-muted">z formularza: {order.emailOriginal} · zmiany: {(order.emailChanges ?? []).map((c) => c.by === "klient" ? "klient" : c.by).join(", ")}</div>}
      {order.emailBounce && <div className="font-semibold text-red-700">E-mail nie dotarł ({new Date(order.emailBounce.at).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}{order.emailBounce.reason ? `: ${order.emailBounce.reason}` : ""}). Klient widzi prośbę o poprawę na stronie zamówienia.</div>}
      {payerDiffers && (
        <div className="font-semibold text-amber-900">
          Płacący podał inny adres: {order.payerEmail}{" "}
          {order.emailSentAt && (
            <button type="button" disabled={busy} className="underline" onClick={() => {
              if (window.confirm(`Wysłać piosenkę także na ${order.payerEmail}?`)) void call({ action: "send_to_payer" }, () => `Wysłano też na ${order.payerEmail}.`);
            }}>wyślij też tam</button>
          )}{" "}
          <button type="button" disabled={busy} className="underline" onClick={() => {
            if (window.confirm(`Ustawić ${order.payerEmail} jako adres zamówienia?${order.emailSentAt ? " Piosenka zostanie od razu wysłana na ten adres." : ""}`)) void call({ action: "change_email", email: order.payerEmail }, (d) => d.resent ? "Ustawiono i wysłano." : "Ustawiono.");
          }}>ustaw jako adres</button>
        </div>
      )}
      {note && <div className="font-semibold">{note}</div>}
    </div>
  );
}

/** E-mail, IP, device and source of the buyer, and how many other orders share the e-mail or IP. */
function BuyerInfo({ order, orders, onChanged }: { order: OrderRecord; orders: OrderRecord[]; onChanged: (o: OrderRecord) => void }) {
  if (order.createdByAdmin) return null;
  const v = order.visitor;
  const email = order.email?.trim().toLowerCase();
  const sameEmail = email ? orders.filter((o) => o.id !== order.id && o.email?.trim().toLowerCase() === email).length : 0;
  const sameIp = v?.ip ? orders.filter((o) => o.id !== order.id && o.visitor?.ip === v.ip).length : 0;
  return (
    <div className="mt-1.5 space-y-0.5 text-xs font-normal">
      <EmailInfo order={order} onChanged={onChanged} />
      <div className="admin-muted">
        {new Date(order.createdAt).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
        {v?.ip ? ` · IP ${v.ip}` : ""}
        {deviceName(v?.userAgent) ? ` · ${deviceName(v?.userAgent)}` : ""}
      </div>
      <CountryInfo order={order} />
      <div>
        Źródło: <span className="font-semibold">{v ? sourceLabel(v) : "brak danych"}</span>
        {v?.referrer && v.referrer !== v.source ? <span className="admin-muted"> (z {v.referrer})</span> : null}
      </div>
      {(sameEmail > 0 || sameIp > 0) && (
        <div className="font-semibold text-amber-900">
          {[sameEmail && `ten sam e-mail: ${sameEmail} inne`, sameIp && `to samo IP: ${sameIp} inne`].filter(Boolean).join(" · ")}
        </div>
      )}
      {order.motif && (
        <div>Na teledysku: <span className="font-semibold">{({ tort: "tort", balony: "balony", roze: "czerwone róże", choinka: "choinka z prezentami", niespodzianka: order.hobbies?.trim() ? `niespodzianka wg opisu (zapas: ${order.motif.text ?? "?"})` : `niespodzianka: ${order.motif.text ?? "?"}`, mezczyzna: "przystojny mężczyzna", kobieta: "piękna kobieta", duet: "duet: mężczyzna i kobieta", zespol: "zespół", ...Object.fromEntries(Object.entries(ENSEMBLES).map(([k, e]) => [k, `muzycy: ${e.label.toLowerCase()}`])), wlasny: order.motif.text ?? "własny pomysł" } as Record<string, string>)[order.motif.kind]}</span></div>
      )}
      {order.paymentReminderAt && (
        <div className="admin-muted">
          Przypomnienie o płatności: {new Date(order.paymentReminderAt).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
        </div>
      )}
      {/* Orders from the step-by-step form (they carry `visitor`) get name forms from the names table. */}
      {v && !order.nameForms && (
        <div className="font-semibold text-amber-900">
          Imię spoza słownika ({order.recipientType === undefined ? "płeć nieznana" : order.recipientType}): sprawdź odmianę w tekście i na kartce
        </div>
      )}
    </div>
  );
}

/** Unpaid orders sit in "queued": say what the customer got instead. */
function stateLabel(order: OrderRecord, state: string | undefined) {
  if (order.paymentStatus === "paid" || state !== "queued") return state;
  if (order.assets?.audioPreview) return "czeka na płatność · fragment gotowy";
  if (order.musicJob) return "czeka na płatność · piosenka powstaje";
  return order.songPreview?.skipped
    ? `czeka na płatność · bez fragmentu (${order.songPreview.skipped})`
    : "czeka na płatność · bez fragmentu";
}

/**
 * Listen to or download the song (also before payment) and the 30 s clip. With both of the
 * provider's variants: each version, which one goes into the film ("w filmie") and which one
 * the customer chose on the order page, plus the second version's clip, and the finished films.
 */
function SongLinks({ order }: { order: OrderRecord }) {
  const full = Boolean(order.assets?.mp3 || order.assets?.sourceAudio || order.musicJob?.audioUrl);
  const clip = Boolean(order.assets?.audioPreview);
  const tracks = order.musicJob?.tracks ?? [];
  const film = order.assets?.video16x9;
  const short = order.assets?.short9x16;
  if (!full && !clip && !tracks.length && !film && !short) return null;
  const href = (part: string, download = false, extra = "") =>
    `/api/admin/orders/${encodeURIComponent(order.tokenHash)}/song?part=${part}${extra}${download ? "&download=1" : ""}`;
  const selected = order.musicJob?.selectedTrackIndex ?? 0;
  const chosen = order.songPreview?.chosenVersion;
  const versions = order.songPreview?.versions;
  return (
    <div className="mt-1 space-y-0.5 text-xs">
      {(film || short) && (
        <div className="flex flex-wrap gap-x-2">
          {film && <>
            <a href={href("film")} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Teledysk</a>
            <a href={href("film", true)} className="admin-accent underline">pobierz</a>
          </>}
          {short && <>
            <a href={href("short")} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Short 9:16</a>
            <a href={href("short", true)} className="admin-accent underline">pobierz</a>
          </>}
        </div>
      )}
      {/* Numbered as the customer sees them: "Wersja 1" is the automatic pick. */}
      {tracks.length > 1 ? (versions ?? [selected, ...tracks.map((_, i) => i).filter((i) => i !== selected)]).map((i, n) => {
        const t = tracks[i];
        if (!t) return null;
        const customerPick = chosen === n + 1;
        return (
          <div key={i} className="flex flex-wrap items-center gap-x-2">
            <a href={href("track", false, `&i=${i}`)} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Wersja {n + 1}</a>
            <a href={href("track", true, `&i=${i}`)} className="admin-accent underline">pobierz</a>
            <span className="admin-muted">
              {[t.durationSeconds ? `${t.durationSeconds} s` : null, typeof t.vocalStartSeconds === "number" ? `śpiew od ${t.vocalStartSeconds.toFixed(1)} s` : null, t.qc?.ok === false ? "⚠ kontrola" : null].filter(Boolean).join(" · ")}
            </span>
            {i === selected && <span className="rounded bg-green-100 px-1 font-semibold text-green-800">w filmie</span>}
            {customerPick && <span className="rounded bg-amber-100 px-1 font-semibold text-amber-800">wybór klienta</span>}
          </div>
        );
      }) : full && (
        <div className="flex flex-wrap gap-x-2">
          <a href={href("full")} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Piosenka</a>
          <a href={href("full", true)} className="admin-accent underline">pobierz</a>
        </div>
      )}
      {clip && (
        <div className="flex flex-wrap gap-x-2">
          <a href={href("preview")} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Fragment 30 s</a>
          <a href={href("preview", true)} className="admin-accent underline">pobierz</a>
          {order.assets?.audioPreviewAlt && <>
            <a href={href("preview", false, "&v=2")} target="_blank" rel="noreferrer" className="admin-accent underline">▶ Fragment wersji 2</a>
            <a href={href("preview", true, "&v=2")} className="admin-accent underline">pobierz</a>
          </>}
        </div>
      )}
    </div>
  );
}

/** "Karta ze zdjęcia": the faces from the customer's photos, who stands next to the recipient, and the card. */
function PhotoLinks({ order }: { order: OrderRecord }) {
  const photo = order.photo;
  if (!photo) return null;
  const href = (part: string) => `/api/admin/orders/${encodeURIComponent(order.tokenHash)}/photo?part=${part}`;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs">
      <span className="rounded bg-violet-100 px-1 font-semibold text-violet-800">ze zdjęciem</span>
      <span className="admin-muted">obok: {COMPANION_LABELS[photo.companion]}</span>
      {photo.deletedAt ? <span className="admin-muted">zdjęcia usunięte</span> : <>
        {photo.recipient && <a href={href("recipient")} target="_blank" rel="noreferrer" className="admin-accent underline">jubilat</a>}
        {photo.self && <a href={href("self")} target="_blank" rel="noreferrer" className="admin-accent underline">zamawiający</a>}
      </>}
      {(order.assets?.photoCard || order.assets?.baseImage) && <a href={href("card")} target="_blank" rel="noreferrer" className="admin-accent underline">karta</a>}
    </div>
  );
}

/**
 * A free song waiting for approval: the lyrics (editable) and the song. Approving starts the
 * card and the film; a new text, new music or corrected lyrics come back here for approval.
 */
function SongApproval({ order, busy, onAction }: {
  order: OrderRecord;
  busy: boolean;
  onAction: (action: { action: string; stage?: string; data?: string }) => Promise<void>;
}) {
  const router = useRouter();
  const [lyrics, setLyrics] = useState(order.lyricsResult?.lyrics ?? "");
  const [seenLyrics, setSeenLyrics] = useState(order.lyricsResult?.lyrics);
  if (seenLyrics !== order.lyricsResult?.lyrics) {
    setSeenLyrics(order.lyricsResult?.lyrics);
    setLyrics(order.lyricsResult?.lyrics ?? "");
  }
  const ready = order.musicJob?.status === "completed" && Boolean(order.musicJob.audioUrl);
  const failed = order.musicJob?.status === "failed";
  const edited = lyrics.trim() !== (order.lyricsResult?.lyrics ?? "").trim();
  const src = `/api/admin/orders/${encodeURIComponent(order.tokenHash)}/song?part=full`;
  return (
    <div className="mt-2 w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs md:max-w-md">
      <div className="mb-1 font-semibold text-amber-900">Czeka na zatwierdzenie: „{order.freeSong?.title}”</div>
      {ready ? (
        <audio controls preload="none" src={src} className="mb-2 w-full" />
      ) : failed ? (
        <p className="mb-2 font-semibold text-red-800">Muzyka się nie udała — zrób nową.</p>
      ) : (
        <p className="mb-2">
          Piosenka powstaje (kilka minut)…{" "}
          <button type="button" onClick={() => router.refresh()} className="admin-accent underline">Odśwież</button>
        </p>
      )}
      <textarea
        value={lyrics}
        onChange={(e) => setLyrics(e.target.value)}
        rows={12}
        aria-label={`Tekst piosenki ${order.freeSong?.title ?? ""}`}
        className="admin-field mb-2 w-full px-2 py-1.5 font-mono text-xs"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !ready || edited} onClick={() => onAction({ action: "approve_song" })} className="admin-primary px-3 py-1.5 text-xs">
          Zatwierdź → karta i teledysk
        </button>
        {edited && (
          <button type="button" disabled={busy} onClick={() => onAction({ action: "song_lyrics", data: lyrics })} className="admin-secondary px-3 py-1.5 text-xs font-semibold">
            Zapisz tekst i zrób nową muzykę
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => onAction({ action: "resume_from", stage: "music" })} className="admin-secondary px-3 py-1.5 text-xs">
          Nowa muzyka
        </button>
        <button type="button" disabled={busy} onClick={() => onAction({ action: "resume_from", stage: "lyrics" })} className="admin-secondary px-3 py-1.5 text-xs">
          Nowy tekst i muzyka
        </button>
      </div>
    </div>
  );
}

export function AdminWorkflowClient({ initialOrders, facebookPublications }: { initialOrders: OrderRecord[]; facebookPublications: FacebookPublication[] }) {
  const [orders, setOrders] = useState<OrderRecord[]>(initialOrders);
  // Pick up orders created in the form above after router.refresh().
  const [seen, setSeen] = useState(initialOrders);
  if (seen !== initialOrders) {
    setSeen(initialOrders);
    setOrders(initialOrders);
  }
  const [facebook, setFacebook] = useState(facebookPublications);
  const [busyToken, setBusyToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [stageByOrder, setStageByOrder] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [market, setMarket] = useState<Market>("all");
  /** Phones: orders shown as short cards; "Więcej" opens buyer info, publications and actions. */
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // Live search: every word must appear somewhere in the order (Polish letters optional).
  const shown = useMemo(() => {
    const words = nameKey(query).split(/\s+/).filter(Boolean);
    // Country filter: admin films have no country and show only under "Wszystkie".
    const inCountry = market === "all" ? orders : orders.filter((o) => !o.createdByAdmin && inMarket(o.market?.customerCountry, market));
    if (!words.length) return inCountry;
    return inCountry.filter((o) => {
      const text = nameKey([
        o.recipientName, o.senderName, o.email, o.lyricsResult?.title, o.id, o.tokenHash.slice(0, 12),
        o.occasionType, o.customOccasion, o.paymentStatus, o.productionState, o.fulfillmentStatus,
        o.recipientType, o.visitor?.ip, o.visitor ? sourceLabel(o.visitor) : "", o.visitor?.referrer,
        new Date(o.createdAt).toLocaleDateString("pl-PL"), o.createdByAdmin ? "admin" : "klient",
        o.jobIds?.payu ? "payu" : "", o.youtubeResult?.videoId, o.market?.customerCountry,
      ].filter(Boolean).join(" "));
      return words.every((w) => text.includes(w));
    });
  }, [orders, query, market]);

  async function retryFacebook(order: OrderRecord, kind: FacebookPublication["kind"]) {
    setBusyToken(order.tokenHash);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry_facebook", kind }),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback(`Błąd (${SOCIAL_LABELS[kind].name}): ${data.error || "Nie udało się wznowić publikacji."}`);
        return;
      }
      setFacebook((items) => items.map((item) =>
        item.order_id === order.id && item.kind === kind ? { ...item, state: "pending", last_error: null } : item,
      ));
      setFeedback(`${SOCIAL_LABELS[kind].name}: publikacja ponownie dodana do kolejki.`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  async function unpublish(order: OrderRecord) {
    // Two confirmations: a yes/no, then typing the word, so a stray click never deletes anything.
    if (!window.confirm(`Usunąć film „${order.recipientName}” z YouTube, Facebooka i Instagrama? Tego nie da się cofnąć. Klient zachowa swój plik i stronę zamówienia.`)) return;
    const typed = window.prompt(`Drugie potwierdzenie: wpisz USUŃ, aby na zawsze usunąć publikację filmu „${order.recipientName}”.`);
    if (typed?.trim().toUpperCase() !== "USUŃ") {
      if (typed !== null) setFeedback("Nie usunięto: trzeba wpisać USUŃ.");
      return;
    }
    setBusyToken(order.tokenHash);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unpublish" }),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { error?: string; order?: OrderRecord; removed?: string[]; errors?: string[]; keptKinds?: string[] };
      if (data.order) setOrders((prev) => prev.map((o) => (o.id === data.order!.id ? data.order! : o)));
      if (data.keptKinds) {
        const kept = data.keptKinds;
        setFacebook((items) => items.filter((item) => item.order_id !== order.id || kept.includes(item.kind)));
      }
      const done = data.removed?.length ? `Usunięto: ${data.removed.join(", ")}.` : "Nie było nic opublikowanego; publikacja wyłączona.";
      setFeedback(data.errors?.length ? `${done} Błędy: ${data.errors.join(" | ")}` : data.error ? `Błąd: ${data.error}` : `${order.recipientName}: ${done}`);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  async function songAction(token: string, payload: { action: string; stage?: string; data?: string }) {
    setBusyToken(token);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { error?: string; order?: OrderRecord };
      if (data.order) setOrders((prev) => prev.map((o) => (o.tokenHash === token ? data.order! : o)));
      setFeedback(res.ok
        ? payload.action === "approve_song" ? "Zatwierdzone — powstaje karta i teledysk." : "Powstaje nowa wersja — wróci tu do zatwierdzenia."
        : `Błąd: ${data.error || "Nieznany błąd"}`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  async function resumeFrom(token: string, stage: string) {
    setBusyToken(token);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(token)}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume_from", stage }),
      });
      if (redirectIfSessionExpired(res)) return;
      const data = (await res.json()) as { ok?: boolean; error?: string; order?: OrderRecord };
      if (data.order) {
        setOrders((prev) => prev.map((o) => (o.tokenHash === token ? data.order! : o)));
      }
      setFeedback(
        res.ok
          ? `Wznowiono etap „${STAGE_LABELS[stage]}” dla ${token.slice(0, 6)} — produkcja toczy się automatycznie.`
          : `Błąd (${token.slice(0, 6)}): ${data.error || "Nieznany błąd"}`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Błąd sieci");
    } finally {
      setBusyToken(null);
    }
  }

  if (orders.length === 0) {
    return (
      <p className="admin-muted text-sm">
        Brak zamówień w bieżącej sesji. Złóż testowe zamówienie na stronie głównej.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {feedback && (
        <div role="status" className="admin-notice rounded-xl px-4 py-2.5 text-sm font-semibold">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Szukaj: imię, e-mail, IP, tytuł, źródło, data (2.12.2026), paid / pending…"
          aria-label="Szukaj zamówień"
          className="admin-field w-full max-w-xl px-3 py-2 text-sm"
        />
        <select
          value={market}
          onChange={(e) => setMarket(e.target.value as Market)}
          aria-label="Kraj klienta"
          className="admin-field px-3 py-2 text-sm"
        >
          {MARKETS.map((m) => <option key={m} value={m}>Kraj: {MARKET_LABELS[m]}</option>)}
        </select>
        <span className="admin-muted text-sm">
          {query.trim() || market !== "all" ? `Znaleziono ${shown.length} z ${orders.length}` : `${orders.length} zamówień`}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="block w-full text-left text-sm md:table md:min-w-[48rem]">
          <thead className="hidden text-sm md:table-header-group">
            <tr>
              <th className="py-2 pr-4">Solenizant</th>
              <th className="py-2 pr-4">Okazja</th>
              <th className="py-2 pr-4">Płatność / Zgoda</th>
              <th className="py-2 pr-4">Stan produkcji</th>
              <th className="py-2 pr-4">Kwota / koszt</th>
              <th className="py-2">Wznów etap</th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {shown.map((order) => {
              const isBusy = busyToken === order.tokenHash;
              const state = order.productionState || order.fulfillmentStatus;
              const open = Boolean(expanded[order.id]);
              const more = open ? "block md:block" : "hidden md:block";
              return (
                <tr key={order.id} className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-black/10 px-3 py-2 text-xs align-top md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0 md:text-sm">
                  <td className="w-full font-semibold md:w-auto md:py-3 md:pr-4 md:align-top">
                    <div className="flex items-baseline justify-between gap-2">
                      <span>{order.recipientName}</span>
                      <button
                        type="button"
                        onClick={() => setExpanded((p) => ({ ...p, [order.id]: !open }))}
                        className="admin-accent shrink-0 text-xs font-normal underline md:hidden"
                        aria-expanded={open}
                      >
                        {open ? "Mniej ▴" : "Więcej ▾"}
                      </button>
                    </div>
                    {order.lyricsResult?.title && (
                      <div className="admin-muted mt-0.5 truncate font-normal md:whitespace-normal">
                        {order.lyricsResult.title}
                      </div>
                    )}
                    <div className={more}><BuyerInfo order={order} orders={orders} onChanged={(o) => setOrders((prev) => prev.map((x) => (x.id === o.id ? o : x)))} /></div>
                  </td>
                  <td className="md:py-3 md:pr-4 md:align-top">{order.occasionType}</td>
                  <td className="md:py-3 md:pr-4 md:align-top">
                    <div>{order.paymentStatus}</div>
                    <div className={`${more} ${order.allowPublicDistribution ? "text-emerald-800" : "text-amber-900"}`}>
                      {order.allowPublicDistribution ? "Zgoda YT: TAK" : "Zgoda YT: BRAK"}
                    </div>
                    {order.marketingEmailsAt && <div className={`${more} text-emerald-800`}>Zgoda mark.: TAK</div>}
                  </td>
                  <td className="md:py-3 md:pr-4 md:align-top">
                    <span className="admin-stage inline-block rounded-full px-2.5 py-0.5 font-semibold">
                      {stateLabel(order, state)}
                    </span>
                    {order.freeSong && order.productionState !== "lyrics_ready" && (
                      <div className="admin-muted mt-1 text-xs">Piosenka bez życzeń: „{order.freeSong.title}”</div>
                    )}
                    {order.freeSong && !order.freeSong.approvedAt && (order.productionState === "lyrics_ready" || order.productionState === "paid" || order.productionState === "lyrics_generating") ? (
                      order.productionState === "lyrics_ready"
                        ? <SongApproval order={order} busy={isBusy} onAction={(payload) => songAction(order.tokenHash, payload)} />
                        : <div className="mt-1 text-xs font-semibold text-amber-900">Piszę tekst „{order.freeSong.title}”…</div>
                    ) : <SongLinks order={order} />}
                    <PhotoLinks order={order} />
                    {order.publishHold && (
                      <div className="mt-1 font-semibold text-amber-900 max-w-xs wrap-anywhere">Nie opublikowano (moderacja): {order.publishHold}</div>
                    )}
                    {order.lastError && (
                      <div className="mt-1 text-red-800 max-w-xs wrap-anywhere">{order.lastError}</div>
                    )}
                    {order.youtubeShortResult?.status === "failed" && (
                      <div className="mt-1 text-red-800 max-w-xs wrap-anywhere">
                        YouTube Short: {order.youtubeShortResult.error || "Nie udało się przesłać."}
                      </div>
                    )}
                    <div className={more}>
                    {facebook.filter((item) => item.order_id === order.id).map((item) => (
                      <div key={item.kind} className="mt-1 text-xs">
                        {SOCIAL_LABELS[item.kind].name}: {
                          {
                            pending: "oczekuje",
                            uploading: "wysyłanie",
                            submitted: `przesłano do ${SOCIAL_LABELS[item.kind].target}`,
                            failed: "błąd",
                            needs_review: "wymaga sprawdzenia",
                          }[item.state]
                        }
                        {item.last_error && <div className="text-red-800 max-w-xs wrap-anywhere">{item.last_error}</div>}
                        {(item.state === "pending" || item.state === "failed") && eligibleForFacebook(order, item.kind) && (
                          <button type="button" disabled={isBusy} onClick={() => retryFacebook(order, item.kind)} className="admin-accent ml-1 underline">
                            Ponów
                          </button>
                        )}
                      </div>
                    ))}
                    </div>
                  </td>
                  <td className="md:py-3 md:pr-4 md:align-top">
                    <div className="inline md:block md:text-sm">{order.createdByAdmin ? "Admin · gratis" : formatPricePln(order.amountGrosze)}</div>
                    <div className="admin-accent ml-2 inline font-semibold md:ml-0 md:mt-1 md:block">
                      {order.costs ? `$${order.costs.totalUsd.toFixed(3)}` : "—"}
                    </div>
                    <div className={`${more} admin-muted max-w-[14rem]`}>{costSummary(order)}</div>
                  </td>
                  <td className={`${open ? "block" : "hidden"} w-full pt-1 md:table-cell md:w-auto md:py-3 md:align-top`}>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={stageByOrder[order.tokenHash] ?? suggestedStage(order)}
                        onChange={(e) => setStageByOrder((p) => ({ ...p, [order.tokenHash]: e.target.value }))}
                        aria-label={`Etap do wznowienia: ${order.recipientName}`}
                        className="admin-field px-2 py-2 text-sm"
                      >
                        {Object.entries(STAGE_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={isBusy || order.paymentStatus !== "paid"}
                        onClick={() => resumeFrom(order.tokenHash, stageByOrder[order.tokenHash] ?? suggestedStage(order))}
                        className="admin-primary px-3 py-2 text-sm"
                      >
                        Wznów
                      </button>
                    </div>
                    {order.accessTokenEnc && (
                      <a href={`/api/admin/orders/${encodeURIComponent(order.tokenHash)}/page-link`} target="_blank" rel="noreferrer" className="admin-accent mt-1.5 block underline">
                        Strona zamówienia ↗
                      </a>
                    )}
                    {order.youtubeResult?.url && (
                      <a href={order.youtubeResult.url} target="_blank" rel="noreferrer" className="admin-accent mt-1.5 block underline">
                        YouTube ↗
                      </a>
                    )}
                    {(order.allowPublicDistribution || order.youtubeResult?.videoId || order.youtubeShortResult?.videoId
                      || facebook.some((item) => item.order_id === order.id && item.video_id)) ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => unpublish(order)}
                        className="admin-secondary mt-1.5 px-3 py-1.5 text-xs font-semibold text-red-800"
                      >
                        Usuń publikację (YouTube, Facebook)
                      </button>
                    ) : order.unpublishedAt ? (
                      <div className="admin-muted mt-1.5 text-xs">
                        Publikacja usunięta {new Date(order.unpublishedAt).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
                      </div>
                    ) : null}
                    {order.redo && (
                      <div className="mt-1.5 text-xs font-semibold text-amber-900">
                        Poprawione i wysłane ponownie{order.redo.count > 1 ? ` (${order.redo.count}×)` : ""}: {new Date(order.redo.at).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" })}
                      </div>
                    )}
                    {!order.freeSong && <RedoOrderForm
                      order={order}
                      onDone={(updated, message) => {
                        if (updated) setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
                        setFeedback(message);
                      }}
                    />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
