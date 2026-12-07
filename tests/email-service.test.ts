import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SendMailOptions } from "nodemailer";

const { sendMail } = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail }) },
}));

import { sendOrderConfirmationEmail, sendSongReadyEmail } from "@/services/email/email-service";

describe("transactional email branding", () => {
  beforeEach(() => {
    vi.stubEnv("SMTP_HOST", "test");
    vi.stubEnv("SMTP_USER", "test");
    vi.stubEnv("SMTP_PASS", "test");
    sendMail.mockReset().mockResolvedValue({ messageId: "test-message" });
  });

  it("embeds the gift logo and keeps confirmation details and link", async () => {
    expect(await sendOrderConfirmationEmail({
      to: "test@example.com", recipientName: "<Basia>", orderUrl: "https://example.com/order", amountGrosze: 4999,
    })).toMatchObject({ sent: true });
    const mail = sendMail.mock.calls[0][0] as SendMailOptions;
    expect(mail.html).toContain("&lt;Basia&gt;");
    expect(mail.html).toContain("https://example.com/order");
    expect(mail.html).toContain("POTWIERDZENIE ZAWARCIA UMOWY");
    // The amount the customer paid (with extras), not today's base price.
    expect(mail.text).toContain("cena 49,99\u00a0zł brutto");
    expect(mail.html).toContain("cid:gift-logo@stolatci.pl");
    expect(mail.html).not.toContain("Bezpieczne zamówienie");
    expect(mail.html).not.toContain("Szybka realizacja");
    expect(mail.html).not.toContain("Wyjątkowe życzenia");
    expect(mail.html).not.toContain("zgodę na publikację teledysku i jego fragmentów w mediach społecznościowych");
    expect(mail.attachments).toHaveLength(1);
    expect(mail.attachments?.[0]).toMatchObject({ cid: "gift-logo@stolatci.pl", contentType: "image/png" });
  });

  it("confirms Facebook publication only for orders with the new consent", async () => {
    await sendOrderConfirmationEmail({
      to: "test@example.com", recipientName: "Basia", orderUrl: "https://example.com/order", amountGrosze: 3999,
      facebookConsentVersion: "facebook-full-video-2026-11-30-v1",
    });
    const mail = sendMail.mock.calls[0][0] as SendMailOptions;
    expect(mail.html).toContain("zgodę na publikację teledysku i jego fragmentów w mediach społecznościowych");
    expect(mail.text).toContain("facebook-full-video-2026-11-30-v1");
  });

  it("keeps the thumbnail and 30-second preview link in the ready email", async () => {
    expect(await sendSongReadyEmail({
      to: "test@example.com", recipientName: "Basia", songTitle: "Barbórka",
      orderUrl: "https://example.com/order", hasAudioPreview: true,
      thumbnailAttachment: { filename: "card.png", content: Buffer.from("card") },
    })).toMatchObject({ sent: true });
    const mail = sendMail.mock.calls[0][0] as SendMailOptions;
    expect(mail.html).toContain('src="cid:song-thumbnail@stolatci.pl"');
    expect(mail.html).toContain('width="548" style="display:block;width:100%;height:auto;');
    expect(mail.html).toContain("https://example.com/order#odsluch");
    expect(mail.text).toContain("https://example.com/order#odsluch");
    expect(mail.attachments).toHaveLength(2);
    expect(mail.attachments?.[1]).toMatchObject({ cid: "song-thumbnail@stolatci.pl" });
  });
});
