import nodemailer from "nodemailer";
import { APP_CONFIG } from "@/lib/config";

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

function wrapSimpleHtml(bodyHtml: string): string {
  return `<!doctype html>
<html lang="pl">
<body style="margin:0;padding:20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1a1a1a;background:#ffffff;">
  <div style="max-width:560px;margin:0 auto;">
    ${bodyHtml}
    <p style="margin:24px 0 0;font-size:13px;color:#555555;">
      Pozdrawiamy,<br>
      <strong>StoLatCi.pl</strong> · <a href="mailto:${APP_CONFIG.supportEmail}" style="color:#0f2238;">${APP_CONFIG.supportEmail}</a>
    </p>
  </div>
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
    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: `Zamówienie piosenki dla: ${params.recipientName} – StoLatCi.pl`,
      html: wrapSimpleHtml(
        `<p>Cześć!</p>
        <p>Przyjęliśmy Twoje zamówienie na spersonalizowaną piosenkę z teledyskiem dla <strong>${params.recipientName}</strong>.</p>
        <p>Postęp realizacji oraz gotowe pliki do pobrania znajdziesz tutaj:<br>
        <a href="${params.orderUrl}" style="color:#0f2238;font-weight:700;">${params.orderUrl}</a></p>`
      ),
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
}): Promise<EmailSendResult> {
  const transporter = getTransporter();
  if (!transporter) {
    return { sent: false, provider: "mock", error: "Brak konfiguracji SMTP." };
  }

  try {
    const fromAddr = process.env.RESEND_FROM_EMAIL || `StoLatCi.pl <${APP_CONFIG.supportEmail}>`;
    const ytBlock = params.youtubeUrl
      ? `<p>Teledysk na YouTube:<br><a href="${params.youtubeUrl}" style="color:#0f2238;font-weight:700;">${params.youtubeUrl}</a></p>`
      : "";

    const info = await transporter.sendMail({
      from: fromAddr,
      replyTo: APP_CONFIG.supportEmail,
      to: params.to,
      subject: `Twoja piosenka „${params.songTitle}” jest gotowa!`,
      html: wrapSimpleHtml(
        `<p>Cześć!</p>
        <p>Twoja piosenka <strong>„${params.songTitle}”</strong> dla <strong>${params.recipientName}</strong> jest już gotowa.</p>
        ${ytBlock}
        <p>Pliki do pobrania (MP3, MP4 16:9 oraz formaty 9:16, 4:5, 1:1):<br>
        <a href="${params.orderUrl}" style="color:#0f2238;font-weight:700;">${params.orderUrl}</a></p>
        <p style="font-size:13px;color:#555555;">Pliki na stronie zamówienia są dostępne do pobrania przez 10 dni.</p>`
      ),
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
