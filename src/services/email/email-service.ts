import nodemailer from "nodemailer";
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
<body style="margin:0;padding:0;background-color:#091829;font-family:Arial,Helvetica,sans-serif;color:#101a2b;-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(params.preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#091829;background-image:linear-gradient(160deg,#081725 0%,#10283c 55%,#091927 100%);">
    <tr>
      <td align="center" style="padding:28px 14px 36px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;border-radius:18px;overflow:hidden;background-color:#ffffff;border:1px solid #243b55;box-shadow:0 16px 40px rgba(0,0,0,0.35);">
          <!-- Header -->
          <tr>
            <td align="center" style="background-color:#0f2238;background-image:linear-gradient(115deg,#081725 0%,#122a45 55%,#091927 100%);padding:24px 24px 20px;border-bottom:2px solid #d8b06a;">
              <div style="font-size:24px;line-height:1.2;font-weight:800;letter-spacing:0.2px;color:#ffffff;">
                <span style="color:#ffe0a2;">&#9835;</span> StoLatCi<span style="color:#d8b06a;">.pl</span>
              </div>
              <div style="margin-top:6px;font-size:13px;color:#e8c98b;letter-spacing:0.3px;">
                Muzyczne życzenia dla bliskich
              </div>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="padding:28px 26px 24px;background-color:#ffffff;">
              <h1 style="margin:0 0 10px;text-align:center;font-size:24px;line-height:1.25;font-weight:800;color:#0f2238;">
                ${params.heading}
              </h1>
              <p style="margin:0 0 22px;text-align:center;font-size:15px;line-height:1.55;color:#374151;">
                ${params.lead}
              </p>

              ${params.bodyHtml}

              <!-- Thank you banner -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:24px;background-color:#fbf6ed;background-image:linear-gradient(120deg,#fbf6ed 0%,#f1e4d0 100%);border:1px solid #e6d3b3;border-radius:12px;">
                <tr>
                  <td align="center" style="padding:16px 18px;">
                    <div style="font-size:14px;line-height:1.55;color:#101a2b;font-weight:600;">
                      Dziękujemy, że wybrałeś <span style="color:#0f2238;font-weight:800;">StoLatCi.pl</span>!
                    </div>
                    <div style="margin-top:4px;font-size:13px;line-height:1.5;color:#4b5563;">
                      Mamy nadzieję, że ten muzyczny prezent wywoła wiele uśmiechu i radości! &#128155;
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Trust Footer -->
          <tr>
            <td style="background-color:#f8f6f2;border-top:1px solid #ece3d3;padding:16px 18px 18px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td width="33%" align="center" style="padding:4px 6px;font-size:12px;line-height:1.35;color:#101a2b;font-weight:600;">
                    <span style="color:#bc792d;font-size:14px;">&#128737;</span><br>Bezpieczne zamówienie
                  </td>
                  <td width="33%" align="center" style="padding:4px 6px;font-size:12px;line-height:1.35;color:#101a2b;font-weight:600;">
                    <span style="color:#bc792d;font-size:14px;">&#9889;</span><br>Szybka realizacja
                  </td>
                  <td width="34%" align="center" style="padding:4px 6px;font-size:12px;line-height:1.35;color:#101a2b;font-weight:600;">
                    <span style="color:#bc792d;font-size:14px;">&#128155;</span><br>Wyjątkowe życzenia
                  </td>
                </tr>
              </table>
              <div style="margin-top:12px;padding-top:10px;border-top:1px solid #e7decb;text-align:center;font-size:12px;color:#6b7280;">
                StoLatCi.pl &middot; <a href="mailto:${APP_CONFIG.supportEmail}" style="color:#0f2238;text-decoration:none;font-weight:600;">${APP_CONFIG.supportEmail}</a>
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
function contractConfirmationText(): string {
  const siteUrl = APP_CONFIG.siteUrl.replace(/\/$/, "");
  return [
    "POTWIERDZENIE ZAWARCIA UMOWY",
    `Sprzedawca: ${LEGAL_ENTITY.name}, ${LEGAL_ADDRESS}, NIP ${LEGAL_ENTITY.nip}, ${LEGAL_ENTITY.email}.`,
    `Przedmiot: ${APP_CONFIG.productName} (treść cyfrowa), cena ${formatPricePln()} brutto.`,
    "Składając zamówienie, zażądałeś/aś natychmiastowej realizacji przed upływem terminu odstąpienia od umowy i przyjąłeś/ęłaś do wiadomości, że wraz z rozpoczęciem realizacji (zaraz po opłaceniu) tracisz prawo odstąpienia od umowy (art. 38 ust. 1 pkt 13 ustawy o prawach konsumenta).",
    `Regulamin (wersja ${APP_CONFIG.termsVersion}): ${siteUrl}/regulamin`,
  ].join("\n");
}

function contractConfirmationHtml(): string {
  return `
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:26px;border-top:1px solid #e6d3b3;">
        <tr>
          <td style="padding-top:14px;font-size:11px;line-height:1.55;color:#6b7280;">
            ${contractConfirmationText()
              .split("\n")
              .map((line, i) => (i === 0 ? `<strong style="color:#374151;">${escapeHtml(line)}</strong>` : escapeHtml(line)))
              .join("<br>")}
          </td>
        </tr>
      </table>`;
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  recipientName: string;
  orderUrl: string;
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
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8f6f2;border:1px solid #e6d3b3;border-radius:12px;">
        <tr>
          <td style="padding:18px 20px;">
            <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.6px;color:#8e5419;font-weight:700;">
              Dla kogo
            </div>
            <div style="margin-top:4px;font-size:17px;font-weight:800;color:#0f2238;">
              ${safeName}
            </div>
            <div style="margin-top:10px;font-size:13px;line-height:1.5;color:#4b5563;">
              Tworzymy właśnie tekst, muzykę i spersonalizowany teledysk. Na stronie zamówienia możesz na bieżąco śledzić postęp realizacji.
            </div>
          </td>
        </tr>
      </table>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:22px;">
        <tr>
          <td align="center">
            <a href="${safeOrderUrl}" style="display:inline-block;padding:14px 32px;border-radius:9999px;background-color:#d8b06a;background-image:linear-gradient(180deg,#ffe0a2 0%,#e8b465 55%,#bc792d 100%);border:1px solid #f6d18b;color:#111b25;font-size:16px;font-weight:800;text-decoration:none;box-shadow:0 3px 10px rgba(0,0,0,0.2);">
              &#9654;&nbsp; Sprawdź status zamówienia
            </a>
          </td>
        </tr>
      </table>

      <p style="margin:14px 0 0;text-align:center;font-size:12px;line-height:1.5;color:#6b7280;word-break:break-all;">
        Lub skopiuj link: <a href="${safeOrderUrl}" style="color:#0f2238;font-weight:600;text-decoration:underline;">${safeOrderUrl}</a>
      </p>
  ${contractConfirmationHtml()}
    `;

    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: `Zamówienie piosenki dla: ${params.recipientName} – StoLatCi.pl`,
      text: `Cześć!\n\nPrzyjęliśmy Twoje zamówienie na spersonalizowaną piosenkę z teledyskiem dla: ${params.recipientName}.\n\nPostęp realizacji oraz gotowe pliki znajdziesz tutaj:\n${params.orderUrl}\n\nPozdrawiamy,\nStoLatCi.pl\n\n---\n${contractConfirmationText()}`,
      html: wrapBrandHtml({
        preheader: `Przyjęliśmy zamówienie na piosenkę dla ${params.recipientName}.`,
        heading: "Przyjęliśmy Twoje zamówienie! &#127925;",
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

export async function sendSongReadyEmail(params: {
  to: string;
  recipientName: string;
  songTitle: string;
  orderUrl: string;
  youtubeUrl?: string;
  thumbnailUrl?: string;
  thumbnailAttachment?: {
    filename: string;
    content: Buffer;
    contentType?: string;
  };
  durationLabel?: string;
  occasionLabel?: string;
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
    const primaryWatchUrl = escapeHtml(params.youtubeUrl || params.orderUrl);
    const durationText = escapeHtml(params.durationLabel || "ok. 2–3 min");
    const occasionText = escapeHtml(params.occasionLabel || "Wyjątkowa okazja");
    const thumbnailCid = "song-thumbnail@stolatci.pl";
    const resolvedThumbSrc = params.thumbnailAttachment
      ? `cid:${thumbnailCid}`
      : params.thumbnailUrl
        ? escapeHtml(params.thumbnailUrl)
        : undefined;

    const previewCard = resolvedThumbSrc
      ? `<a href="${primaryWatchUrl}" style="display:block;text-decoration:none;border-radius:12px;overflow:hidden;border:2px solid #d8b06a;">
           <img src="${resolvedThumbSrc}" alt="${safeTitle}" width="270" style="display:block;width:100%;max-width:270px;height:auto;border:0;">
         </a>`
      : `<a href="${primaryWatchUrl}" style="display:block;text-decoration:none;border-radius:12px;overflow:hidden;background-color:#0f2238;background-image:linear-gradient(135deg,#081725 0%,#122a45 60%,#0f2238 100%);border:2px solid #d8b06a;padding:24px 16px;text-align:center;">
           <div style="display:inline-block;width:48px;height:48px;line-height:48px;border-radius:9999px;background-color:#d8b06a;background-image:linear-gradient(180deg,#ffe0a2 0%,#e8b465 55%,#bc792d 100%);color:#111b25;font-size:20px;font-weight:800;">&#9654;</div>
           <div style="margin-top:12px;font-size:15px;line-height:1.35;font-weight:700;color:#ffe0a2;">${safeTitle}</div>
           <div style="margin-top:4px;font-size:12px;color:#e8c98b;">Kliknij, aby obejrzeć teledysk</div>
         </a>`;

    const ytExtraLink = params.youtubeUrl
      ? `<div style="margin-top:6px;font-size:12px;line-height:1.5;color:#6b7280;word-break:break-all;">
           Link YouTube: <a href="${escapeHtml(params.youtubeUrl)}" style="color:#0f2238;font-weight:600;text-decoration:underline;">${escapeHtml(params.youtubeUrl)}</a>
         </div>`
      : "";

    const bodyHtml = `
      <!-- Preview + Metadata 2-column table -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td width="52%" valign="top" style="padding:0 10px 12px 0;">
            ${previewCard}
          </td>
          <td width="48%" valign="top" style="padding:0 0 12px 6px;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f8f6f2;border:1px solid #e6d3b3;border-radius:12px;">
              <tr>
                <td style="padding:14px 14px 10px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#9835; Tytuł filmu</div>
                  <div style="margin-top:3px;font-size:14px;line-height:1.35;font-weight:800;color:#0f2238;">${safeTitle}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#127873; Dla kogo</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#101a2b;">${safeName}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px;border-bottom:1px solid #eadbc3;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#9201; Czas trwania</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#101a2b;">${durationText}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:10px 14px 12px;">
                  <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.5px;color:#8e5419;font-weight:700;">&#128197; Okazja</div>
                  <div style="margin-top:3px;font-size:13px;font-weight:700;color:#101a2b;">${occasionText}</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>

      <!-- Gold CTA Button -->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:14px;">
        <tr>
          <td align="center">
            <a href="${primaryWatchUrl}" style="display:inline-block;padding:15px 34px;border-radius:9999px;background-color:#d8b06a;background-image:linear-gradient(180deg,#ffe0a2 0%,#e8b465 55%,#bc792d 100%);border:1px solid #f6d18b;color:#111b25;font-size:16px;font-weight:800;text-decoration:none;box-shadow:0 4px 12px rgba(0,0,0,0.22);">
              &#9654;&nbsp; Obejrzyj swój film
            </a>
          </td>
        </tr>
      </table>

      <div style="margin-top:16px;text-align:center;">
        <div style="font-size:12px;line-height:1.5;color:#4b5563;word-break:break-all;">
          &#128279; Pobierz pliki (MP3, MP4 16:9, 9:16, 4:5, 1:1):<br>
          <a href="${safeOrderUrl}" style="color:#0f2238;font-weight:700;text-decoration:underline;">${safeOrderUrl}</a>
        </div>
        ${ytExtraLink}
        <div style="margin-top:8px;font-size:11px;color:#6b7280;">
          Pliki na stronie zamówienia są dostępne do pobrania przez 10 dni.
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: `Twoja piosenka „${params.songTitle}” jest gotowa!`,
      text: `Cześć!\n\nTwoja piosenka „${params.songTitle}” dla ${params.recipientName} jest już gotowa.\n\nObejrzyj film: ${params.youtubeUrl || params.orderUrl}\nPobierz pliki (MP3, MP4 16:9, 9:16, 4:5, 1:1): ${params.orderUrl}\n\nPliki są dostępne przez 10 dni.\n\nDziękujemy, że wybrałeś StoLatCi.pl!`,
      attachments: params.thumbnailAttachment
        ? [
            {
              filename: params.thumbnailAttachment.filename,
              content: params.thumbnailAttachment.content,
              contentType: params.thumbnailAttachment.contentType || "image/png",
              cid: thumbnailCid,
            },
          ]
        : undefined,
      html: wrapBrandHtml({
        preheader: `Twoja piosenka „${params.songTitle}” dla ${params.recipientName} jest już gotowa!`,
        heading: "Twoja piosenka jest gotowa! &#127881;",
        lead: "Z radością przekazujemy Ci link do wyjątkowego filmu z muzycznymi życzeniami od <strong>StoLatCi.pl</strong>.",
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
