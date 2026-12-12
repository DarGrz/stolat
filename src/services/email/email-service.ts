import nodemailer from "nodemailer";
import sharp from "sharp";
import { APP_CONFIG, LEGAL_ADDRESS, LEGAL_ENTITY, formatPricePln } from "@/lib/config";

export interface EmailSendResult {
  sent: boolean;
  provider: "smtp" | "mock";
  messageId?: string;
  error?: string;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function brandLogoAttachment() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#b66a19" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"/></svg>`;
  return {
    filename: "stolatci-prezent.png",
    content: await sharp(Buffer.from(svg)).png().toBuffer(),
    contentType: "image/png",
    cid: "gift-logo@stolatci.pl",
  };
}

function wrapBrandHtml(params: {
  preheader: string;
  heading: string;
  lead: string;
  bodyHtml: string;
}): string {
  return `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8ece0;font-family:Arial,Helvetica,sans-serif;color:#38282a;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8ece0;">
    <tr>
      <td align="center" style="padding:28px 14px 36px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;border-radius:18px;overflow:hidden;background-color:#fffcf8;border:1px solid #e8d4c6;">
          <!-- Header -->
          <tr>
            <td align="center" style="background-color:#fcf6f0;padding:24px 24px 20px;border-bottom:1px solid #e8d4c6;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
                <td style="padding-right:7px;"><img src="cid:gift-logo@stolatci.pl" alt="" width="44" height="44" style="display:block;border:0;"></td>
                <td style="font-family:Georgia,serif;font-size:32px;line-height:1;color:#66102a;font-weight:600;">StoLatCi.pl</td>
              </tr></table>
              <div style="margin-top:6px;font-size:11px;color:#684c43;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Piosenki na prezent</div>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:28px 26px 24px;background-color:#fffcf8;">
              <h1 style="margin:0 0 10px;text-align:center;font-family:Georgia,serif;font-size:27px;line-height:1.25;font-weight:600;color:#66102a;">
                ${params.heading}
              </h1>
              <p style="margin:0 0 22px;text-align:center;font-size:15px;line-height:1.55;color:#473532;">
                ${params.lead}
              </p>

              ${params.bodyHtml}

              <!-- Thank you banner -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;background-color:#f9eee4;border:1px solid #e8d4c6;border-radius:12px;">
                <tr>
                  <td align="center" style="padding:16px 18px;">
                    <div style="font-size:14px;line-height:1.55;color:#38282a;font-weight:600;">
                      Dziękujemy, że wybrałeś <span style="color:#66102a;font-weight:800;">StoLatCi.pl</span>!
                    </div>
                    <div style="margin-top:4px;font-size:13px;line-height:1.5;color:#59433d;">
                      Mamy nadzieję, że ten muzyczny prezent wywoła wiele uśmiechu i radości! &#128155;
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#fcf6f0;border-top:1px solid #e8d4c6;padding:16px 18px 18px;">
              <div style="text-align:center;font-size:12px;color:#68544e;">
                StoLatCi.pl &middot; <a href="mailto:${APP_CONFIG.supportEmail}" style="color:#66102a;text-decoration:none;font-weight:600;">${APP_CONFIG.supportEmail}</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function verifySmtpConnection(): Promise<{ ok: boolean; error?: string }> {
  const transporter = getTransporter();
  if (!transporter) {
    return { ok: false, error: "Brak konfiguracji SMTP w zmiennych środowiskowych." };
  }
  try {
    await transporter.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "SMTP verify failed" };
  }
}

/** Potwierdzenie zawarcia umowy + zgody na natychmiastową realizację (art. 21 ust. 1 i art. 38 ust. 1 pkt 13 u.p.k.). */
function contractConfirmationText(amountGrosze: number, facebookConsentVersion?: string): string {
  const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
  return [
    "POTWIERDZENIE ZAWARCIA UMOWY",
    `Sprzedawca: ${LEGAL_ENTITY.name}, ${LEGAL_ADDRESS}, NIP ${LEGAL_ENTITY.nip}, ${LEGAL_ENTITY.email}.`,
    `Przedmiot: ${APP_CONFIG.productName} (treść cyfrowa), cena ${formatPricePln(amountGrosze)} brutto.`,
    "Przy składaniu zamówienia potwierdzasz rozpoczęcie realizacji od razu po płatności, przed upływem terminu do odstąpienia od umowy, i przyjmujesz do wiadomości utratę prawa odstąpienia po spełnieniu świadczenia (art. 38 ust. 1 pkt 13 ustawy o prawach konsumenta).",
    ...(facebookConsentVersion ? [`Wyrażono zgodę na publikację teledysku i jego fragmentów w mediach społecznościowych StoLatCi.pl (wersja ${facebookConsentVersion}).`] : []),
    `Regulamin (wersja ${APP_CONFIG.termsVersion}): ${siteUrl}/regulamin`,
  ].join("\n");
}

function contractConfirmationHtml(amountGrosze: number, facebookConsentVersion?: string): string {
  return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:26px;border-top:1px solid #e6d3b3;">
        <tr>
          <td style="padding-top:14px;font-size:11px;line-height:1.55;color:#68544e;">
            ${contractConfirmationText(amountGrosze, facebookConsentVersion)
              .split("\n")
              .map((line, i) => (i === 0 ? `<strong style="color:#38282a;">${escapeHtml(line)}</strong>` : escapeHtml(line)))
              .join("<br>")}
          </td>
        </tr>
      </table>`;
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  recipientName: string;
  orderUrl: string;
  /** What the customer paid (the price at checkout, with any extras). */
  amountGrosze: number;
  facebookConsentVersion?: string;
}): Promise<EmailSendResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, provider: "mock", error: "Brak konfiguracji SMTP." };
  }

  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const safeName = escapeHtml(params.recipientName);
    const safeOrderUrl = escapeHtml(params.orderUrl);

    const bodyHtml = `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fcf6f0;border:1px solid #e8d4c6;border-radius:12px;">
        <tr>
          <td style="padding:18px 20px;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#8e5419;font-weight:700;">
              Dla kogo
            </div>
            <div style="margin-top:4px;font-size:17px;font-weight:800;color:#66102a;">
              ${safeName}
            </div>
            <div style="margin-top:10px;font-size:13px;line-height:1.5;color:#59433d;">
              Tworzymy właśnie tekst, muzykę i spersonalizowany teledysk. Na stronie zamówienia możesz na bieżąco śledzić postęp realizacji.
            </div>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;">
        <tr>
          <td align="center">
            <a href="${safeOrderUrl}" style="display:inline-block;padding:14px 32px;border-radius:9999px;background-color:#66102a;color:#fffaf3;font-size:16px;font-weight:700;text-decoration:none;">
              &#9654;&nbsp; Sprawdź status zamówienia
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:14px 0 0;text-align:center;font-size:12px;line-height:1.5;color:#68544e;word-break:break-all;">
        Lub skopiuj link: <a href="${safeOrderUrl}" style="color:#66102a;font-weight:600;text-decoration:underline;">${safeOrderUrl}</a>
      </p>
  ${contractConfirmationHtml(params.amountGrosze, params.facebookConsentVersion)}
    `;

    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: `Zamówienie piosenki dla: ${params.recipientName} – StoLatCi.pl`,
      attachments: [await brandLogoAttachment()],
      text: `Cześć!\n\nDziękujemy! Twoja płatność została przyjęta, a zamówienie przekazane do realizacji: spersonalizowana piosenka z teledyskiem dla: ${params.recipientName}.\n\nPostęp realizacji oraz gotowe pliki znajdziesz tutaj:\n${params.orderUrl}\n\nPozdrawiamy,\nStoLatCi.pl\n\n---\n${contractConfirmationText(params.amountGrosze, params.facebookConsentVersion)}`,
      html: wrapBrandHtml({
        preheader: `Płatność przyjęta, zamówienie na piosenkę dla ${params.recipientName} jest w realizacji.`,
        heading: "Dziękujemy! Twoja płatność została przyjęta, a zamówienie przekazane do realizacji.",
        lead: `Tworzymy wyjątkową muzyczną niespodziankę dla <strong>${safeName}</strong>.`,
        bodyHtml,
      }),
    });

    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return {
      sent: false,
      provider: "smtp",
      error: err instanceof Error ? err.message : "SMTP send error",
    };
  }
}

const CORRECTED_TEXT = "Czasem zdarza się, że coś pójdzie nie tak, dlatego przesyłamy Ci nową, poprawioną wersję piosenki. Ten link zastępuje poprzedni.";

export async function sendSongReadyEmail(params: {
  to: string;
  recipientName: string;
  songTitle: string;
  orderUrl: string;
  hasAudioPreview?: boolean;
  youtubeUrl?: string;
  /** The full film on our Facebook page, once published there. */
  facebookUrl?: string;
  thumbnailUrl?: string;
  thumbnailAttachment?: {
    filename: string;
    content: Buffer;
    contentType?: string;
  };
  durationLabel?: string;
  occasionLabel?: string;
  /** Wishes with the film link for the person celebrating (SMS page and WhatsApp). */
  /** Page with the wishes and the film link to copy into an SMS, a messenger or an e-mail. */
  share?: { pageUrl: string };
  /** A corrected film sent again after the admin fixed the order: apologise and explain. */
  corrected?: boolean;
}): Promise<EmailSendResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, provider: "mock", error: "Brak konfiguracji SMTP." };
  }

  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const safeName = escapeHtml(params.recipientName);
    const safeTitle = escapeHtml(params.songTitle);
    const safeOrderUrl = escapeHtml(params.orderUrl);
    // The film page has the film and the buttons for sending the wishes (SMS, copy).
    const primaryWatchUrl = escapeHtml(params.share?.pageUrl || params.youtubeUrl || params.orderUrl);
    const previewUrl = params.hasAudioPreview ? `${params.orderUrl}#odsluch` : null;
    const durationText = escapeHtml(params.durationLabel || "ok. 2–3 min");
    const occasionText = escapeHtml(params.occasionLabel || "Wyjątkowa okazja");
    const thumbnailCid = "song-thumbnail@stolatci.pl";
    const resolvedThumbSrc = params.thumbnailAttachment
      ? `cid:${thumbnailCid}`
      : params.thumbnailUrl
        ? escapeHtml(params.thumbnailUrl)
        : undefined;

    const previewCard = resolvedThumbSrc
      ? `<a href="${primaryWatchUrl}" style="display:block;text-decoration:none;border-radius:12px;overflow:hidden;border:1px solid #e8d4c6;">
           <img src="${resolvedThumbSrc}" alt="${safeTitle}" width="548" style="display:block;width:100%;height:auto;border:0;">
         </a>`
      : `<a href="${primaryWatchUrl}" style="display:block;text-decoration:none;border-radius:12px;overflow:hidden;background-color:#f9eee4;border:1px solid #e8d4c6;padding:24px 16px;text-align:center;">
           <div style="display:inline-block;width:48px;height:48px;line-height:48px;border-radius:9999px;background-color:#66102a;color:#fffaf3;font-size:20px;font-weight:800;">&#9654;</div>
           <div style="margin-top:12px;font-size:15px;line-height:1.35;font-weight:700;color:#66102a;">${safeTitle}</div>
           <div style="margin-top:4px;font-size:12px;color:#59433d;">Kliknij, aby obejrzeć teledysk</div>
         </a>`;

    const ytExtraLink = params.youtubeUrl
      ? `<div style="margin-top:6px;font-size:12px;line-height:1.5;color:#68544e;word-break:break-all;">
           Link YouTube: <a href="${escapeHtml(params.youtubeUrl)}" style="color:#66102a;font-weight:600;text-decoration:underline;">${escapeHtml(params.youtubeUrl)}</a>
         </div>`
      : "";

    const bodyHtml = `
      <!-- Preview + Metadata -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="padding:0 0 12px;">
            ${previewCard}
          </td>
        </tr>
        <tr>
          <td style="padding:0 0 12px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fcf6f0;border:1px solid #e8d4c6;border-radius:12px;">
              <tr>
                <td style="padding:14px 14px 10px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#9835; Tytuł filmu</div>
                  <div style="margin-top:3px;font-size:14px;line-height:1.35;font-weight:800;color:#66102a;">${safeTitle}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#127873; Dla kogo</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#38282a;">${safeName}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#9201; Czas trwania</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#38282a;">${durationText}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px 12px;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#128197; Okazja</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#38282a;">${occasionText}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <!-- CTA Button -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;">
        <tr>
          <td align="center">
            <a href="${primaryWatchUrl}" style="display:inline-block;padding:15px 34px;border-radius:9999px;background-color:#66102a;color:#fffaf3;font-size:16px;font-weight:700;text-decoration:none;">
              &#9654;&nbsp; Obejrzyj swój film
            </a>
          </td>
        </tr>
        ${params.youtubeUrl || params.facebookUrl ? `<tr>
          <td align="center" style="padding-top:10px;">
            ${params.youtubeUrl ? `<a href="${escapeHtml(params.youtubeUrl)}" style="display:inline-block;margin:4px;padding:11px 22px;border-radius:9999px;border:2px solid #66102a;color:#66102a;font-size:14px;font-weight:700;text-decoration:none;">&#9654;&nbsp; Obejrzyj na YouTube</a>` : ""}
            ${params.facebookUrl ? `<a href="${escapeHtml(params.facebookUrl)}" style="display:inline-block;margin:4px;padding:11px 22px;border-radius:9999px;border:2px solid #66102a;color:#66102a;font-size:14px;font-weight:700;text-decoration:none;">&#9654;&nbsp; Obejrzyj na Facebooku</a>` : ""}
          </td>
        </tr>` : ""}
      </table>

      ${params.share ? `
      <p style="margin:14px 0 0;text-align:center;font-size:14px;line-height:1.55;color:#38282a;">
        &#127873; Na stronie filmu jednym kliknięciem <b>wyślesz życzenia SMS-em</b> albo je <b>skopiujesz</b> do Messengera, WhatsAppa lub e-maila.
      </p>` : ""}

      <div style="margin-top:16px;text-align:center;">
        <div style="font-size:12px;line-height:1.5;color:#59433d;word-break:break-all;">
          &#128279; Pobierz pliki (MP3 i MP4):<br>
          <a href="${safeOrderUrl}" style="color:#66102a;font-weight:700;text-decoration:underline;">${safeOrderUrl}</a>
        </div>
        ${ytExtraLink}
        ${previewUrl ? `<p><a href="${escapeHtml(previewUrl)}" style="color:#66102a;font-weight:700;">Posłuchaj fragmentu piosenki (30 sekund)</a></p>` : ""}
        <div style="margin-top:8px;font-size:11px;color:#68544e;">
          Pliki na stronie zamówienia są dostępne do pobrania przez 10 dni.
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: params.corrected
        ? `Nowa, poprawiona wersja piosenki „${params.songTitle}”`
        : `Twoja piosenka „${params.songTitle}” jest gotowa!`,
      text: `Cześć!\n\n${params.corrected ? `${CORRECTED_TEXT}\n\n` : ""}Twoja piosenka „${params.songTitle}” dla ${params.recipientName} jest już gotowa.\n\n${previewUrl ? `Posłuchaj fragmentu piosenki (30 sekund): ${previewUrl}\n` : ""}Obejrzyj film: ${params.youtubeUrl || params.orderUrl}\n${params.facebookUrl ? `Film na Facebooku: ${params.facebookUrl}\n` : ""}Pobierz pliki (MP3 i MP4): ${params.orderUrl}\n${params.share ? `\nFilm i życzenia do wysłania SMS-em lub skopiowania: ${params.share.pageUrl}\n` : ""}\nPliki są dostępne przez 10 dni.\n\nDziękujemy, że wybrałeś StoLatCi.pl!`,
      attachments: [
        await brandLogoAttachment(),
        ...(params.thumbnailAttachment
        ? [
            {
              filename: params.thumbnailAttachment.filename,
              content: params.thumbnailAttachment.content,
              contentType: params.thumbnailAttachment.contentType || "image/png",
              cid: thumbnailCid,
            },
          ]
        : []),
      ],
      html: wrapBrandHtml({
        preheader: params.corrected
          ? `Przesyłamy nową, poprawioną wersję piosenki dla ${params.recipientName}.`
          : `Twoja piosenka „${params.songTitle}” dla ${params.recipientName} jest już gotowa!`,
        heading: params.corrected ? "Nowa wersja Twojej piosenki &#127881;" : "Twoja piosenka jest gotowa! &#127881;",
        lead: params.corrected
          ? `${escapeHtml(CORRECTED_TEXT)} Przepraszamy za kłopot i życzymy wielu wzruszeń!`
          : "Z radością przekazujemy Ci link do wyjątkowego filmu z muzycznymi życzeniami od <strong>StoLatCi.pl</strong>.",
        bodyHtml,
      }),
    });

    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return {
      sent: false,
      provider: "smtp",
      error: err instanceof Error ? err.message : "SMTP send error",
    };
  }
}

/** Addresses from ADMIN_EMAILS (comma-separated) that get a note about every purchase. */
function adminRecipients(): string[] {
  return (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter((e) => /^[^@\s]+@[^@\s]+$/.test(e));
}

/** Short internal note for the shop owner: someone just paid for a song. */
export async function sendAdminPurchaseEmail(params: {
  recipientName: string;
  occasion: string;
  amountGrosze: number;
  customerEmail: string;
  publicConsent: boolean;
  wantsInvoice: boolean;
  orderId: string;
}): Promise<EmailSendResult> {
  const transporter = getTransporter();
  const to = adminRecipients();
  if (!transporter || to.length === 0) {
    return { sent: false, provider: "mock", error: !transporter ? "Brak konfiguracji SMTP." : "Brak ADMIN_EMAILS." };
  }
  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const adminUrl = `${APP_CONFIG.siteUrl.replace(/\/$/, "")}/admin`;
    const price = formatPricePln(params.amountGrosze);
    const rows: Array<[string, string]> = [
      ["Dla kogo", params.recipientName],
      ["Okazja", params.occasion],
      ["Kwota", price],
      ["Klient", params.customerEmail],
      ["Zgoda na YouTube", params.publicConsent ? "TAK" : "NIE"],
      ["Faktura", params.wantsInvoice ? "TAK" : "NIE"],
      ["Zamówienie", params.orderId],
    ];
    const info = await transporter.sendMail({
      from: fromAddr,
      to,
      subject: `💰 Nowe zamówienie: ${params.recipientName} (${price})`,
      text: `${rows.map(([k, v]) => `${k}: ${v}`).join("\n")}\n\nPanel: ${adminUrl}\n\nProdukcja ruszyła automatycznie.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#38282a">
        <p style="font-size:16px;font-weight:bold;color:#66102a">Nowe opłacone zamówienie — produkcja ruszyła automatycznie.</p>
        <table cellpadding="4" style="border-collapse:collapse">${rows
          .map(([k, v]) => `<tr><td style="color:#8e5419">${escapeHtml(k)}</td><td><strong>${escapeHtml(v)}</strong></td></tr>`)
          .join("")}</table>
        <p><a href="${escapeHtml(adminUrl)}" style="color:#66102a;font-weight:bold">Otwórz panel admina</a></p>
      </div>`,
    });
    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return { sent: false, provider: "smtp", error: err instanceof Error ? err.message : "SMTP send error" };
  }
}

/** Short internal note for the shop owner (ADMIN_EMAILS), e.g. the OSS threshold alert. */
export async function sendAdminNoticeEmail(params: { subject: string; lines: string[]; link?: string; linkLabel?: string }): Promise<EmailSendResult> {
  const transporter = getTransporter();
  const to = adminRecipients();
  if (!transporter || to.length === 0) {
    return { sent: false, provider: "mock", error: !transporter ? "Brak konfiguracji SMTP." : "Brak ADMIN_EMAILS." };
  }
  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const link = params.link ? `${APP_CONFIG.siteUrl.replace(/\/$/, "")}${params.link}` : undefined;
    const info = await transporter.sendMail({
      from: fromAddr,
      to,
      subject: params.subject,
      text: `${params.lines.join("\n")}${link ? `\n\n${link}` : ""}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#38282a">${params.lines
        .map((line) => `<p>${escapeHtml(line)}</p>`).join("")}${link ? `<p><a href="${escapeHtml(link)}" style="color:#66102a;font-weight:bold">${escapeHtml(params.linkLabel ?? "Otwórz panel")}</a></p>` : ""}</div>`,
    });
    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return { sent: false, provider: "smtp", error: err instanceof Error ? err.message : "SMTP send error" };
  }
}

/**
 * One reminder for an order whose payment was not finished: the button opens a new
 * payment page for the same order (no need to fill the form again).
 */
export async function sendPaymentReminderEmail(params: {
  to: string;
  /** "dla Krzyśka" or "dla: Brajan". */
  forWhom: string;
  resumeUrl: string;
  priceLabel: string;
  /** Order page with the first 30 s of the song, when it was made before payment. */
  listenUrl?: string;
  /** The order page with the song's second version (A/B test): offered in place of the first clip. */
  altListenUrl?: string;
  /** Which reminder: 1 (30 min after the order), 2 (next day 10:00), 3 (last chance, next day 20:30). */
  stage?: 1 | 2 | 3;
  /** When the order is switched off, for the last reminder: "dziś" or "jutro" and the time. */
  expires?: { day: "dziś" | "jutro"; time: string };
}): Promise<EmailSendResult> {
  const stage = params.stage ?? 1;
  const last = stage === 3;
  const expires = params.expires ? `${params.expires.day} o ${params.expires.time}` : "wkrótce";
  const transporter = getTransporter();
  if (!transporter) return { sent: false, provider: "mock", error: "Brak konfiguracji SMTP." };
  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const forWhom = escapeHtml(params.forWhom);
    const url = escapeHtml(params.resumeUrl);
    const price = escapeHtml(params.priceLabel);
    const listen = params.listenUrl ? escapeHtml(params.listenUrl) : null;
    const alt = listen && params.altListenUrl ? escapeHtml(params.altListenUrl) : null;
    const intro = alt
      ? `Nagraliśmy dla Ciebie także <strong style="color:#66102a;">drugą wersję piosenki ${forWhom}</strong>! Posłuchaj obu
            i wybierz tę, która bardziej Ci się podoba &ndash; to ją dostaniesz z teledyskiem e-mailem, zwykle w kilka minut.`
      : listen
      ? `Piosenka <strong style="color:#66102a;">${forWhom}</strong> już powstała! Posłuchaj jej początku &ndash; to pierwsze 30 sekund.
            Po opłaceniu dostaniesz całą piosenkę z teledyskiem e-mailem, zwykle w kilka minut.`
      : `Twoje zamówienie <strong style="color:#66102a;">piosenki z teledyskiem ${forWhom}</strong> czeka na płatność.
            Gdy tylko zapłacisz, zaczniemy ją tworzyć &ndash; gotowy teledysk dostaniesz e-mailem zwykle w kilka minut.`;
    const listenButton = listen ? `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;">
        <tr>
          <td align="center">
            <a href="${alt ?? listen}" style="display:inline-block;padding:15px 34px;border-radius:9999px;background-color:#b66a19;color:#fffaf3;font-size:16px;font-weight:700;text-decoration:none;">
              &#9654;&nbsp; ${alt ? "Posłuchaj drugiej wersji" : "Posłuchaj fragmentu piosenki"}
            </a>
          </td>
        </tr>
      </table>` : "";
    const bodyHtml = `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#fcf6f0;border:1px solid #e8d4c6;border-radius:12px;">
        <tr>
          <td style="padding:18px 20px;font-size:14px;line-height:1.6;color:#38282a;">
            ${intro}
          </td>
        </tr>
      </table>${listenButton}
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;">
        <tr>
          <td align="center">
            <a href="${url}" style="display:inline-block;padding:15px 34px;border-radius:9999px;background-color:#66102a;color:#fffaf3;font-size:16px;font-weight:700;text-decoration:none;">
              &#127925;&nbsp; Dokończ zamówienie &ndash; ${price}
            </a>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0;text-align:center;font-size:12px;line-height:1.6;color:#68544e;">
        Możesz zapłacić BLIK-iem, kartą lub szybkim przelewem. Jeśli płatność się nie udała albo masz pytanie,
        po prostu odpowiedz na tę wiadomość.<br>
        ${last
          ? `To ostatnie przypomnienie &ndash; zamówienie wygaśnie ${expires}, a piosenka zostanie usunięta.`
          : "Jeśli zmieniłeś zdanie, nie musisz nic robić &ndash; zamówienie wygaśnie samo po 48 godzinach."}
      </p>
    `;
    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: last
        ? `Ostatnia szansa: piosenka ${params.forWhom} zniknie ${params.expires?.day ?? "wkrótce"}`
        : stage === 2
          ? `Piosenka ${params.forWhom} wciąż czeka 🎵`
          : params.altListenUrl ? `Mamy drugą wersję piosenki ${params.forWhom} 🎵`
          : params.listenUrl ? `Posłuchaj piosenki ${params.forWhom} 🎵` : `Twoja piosenka ${params.forWhom} czeka 🎵`,
      attachments: [await brandLogoAttachment()],
      text: `Dzień dobry!\n\n${params.altListenUrl ? `Nagraliśmy dla Ciebie także drugą wersję piosenki ${params.forWhom}! Posłuchaj obu i wybierz ulubioną: ${params.altListenUrl}\n\n` : params.listenUrl ? `Piosenka ${params.forWhom} już powstała! Posłuchaj jej początku (30 sekund): ${params.listenUrl}\n\n` : ""}Twoje zamówienie piosenki z teledyskiem ${params.forWhom} czeka na płatność. Gdy tylko zapłacisz, zaczniemy ją tworzyć – gotowy teledysk dostaniesz e-mailem zwykle w kilka minut.\n\nDokończ zamówienie (${params.priceLabel}): ${params.resumeUrl}\n\nJeśli płatność się nie udała albo masz pytanie, odpowiedz na tę wiadomość. ${last ? `To ostatnie przypomnienie – zamówienie wygaśnie ${expires}, a piosenka zostanie usunięta.` : "Jeśli zmieniłeś zdanie, nie musisz nic robić – zamówienie wygaśnie samo po 48 godzinach."}\n\nStoLatCi.pl`,
      html: wrapBrandHtml({
        preheader: `Zamówienie piosenki ${params.forWhom} czeka na płatność – wystarczy jedno kliknięcie.`,
        heading: last ? "Ostatnia szansa na tę piosenkę" : "Twoja piosenka czeka &#127925;",
        lead: last
          ? `${expires.charAt(0).toUpperCase() + expires.slice(1)} usuniemy piosenkę <strong>${forWhom}</strong>. Zapłać teraz, a teledysk dostaniesz zwykle w kilka minut.`
          : stage === 1
            // The first one is a gentle nudge: the song is there, whenever they have a moment.
            ? `Przypominamy delikatnie o piosence <strong>${forWhom}</strong> &ndash; czeka, kiedy tylko znajdziesz chwilę.`
            : `Zostało tylko jedno kliknięcie do prezentu <strong>${forWhom}</strong>.`,
        bodyHtml,
      }),
    });
    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    return { sent: false, provider: "smtp", error: err instanceof Error ? err.message : "SMTP send error" };
  }
}
