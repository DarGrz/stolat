/**
 * Our e-mail did not reach the customer: the mail server returns a delivery report (DSN, "Mail
 * Delivery Failed / Undelivered Mail") to our mailbox. From it: the failed address and the reason;
 * the order is marked (the order page asks for a correct address), the admin gets an e-mail.
 */
import { orderStore } from "@/lib/orders-store";
import { sendAdminNoticeEmail } from "@/services/email/email-service";

export interface Bounce { address: string; reason: string }

const SUBJECT = /undeliver|delivery (status notification|failure|has failed)|mail delivery (failed|subsystem)|returned mail|failure notice|niedostarcz|nie (można|mozna) dostarczyć|zwrot/i;

/** A delivery report's failed address and reason, or null when the message is not a hard bounce. */
export function parseBounce(subject: string, text: string): Bounce | null {
  const report = SUBJECT.test(subject) || /^Final-Recipient:/im.test(text);
  if (!report) return null;
  // A temporary delay ("delayed", "will retry", action: delayed) is not a bounce.
  if (/^Action:\s*delayed/im.test(text) || /delivery (has been )?delayed|will (be )?retr(y|ied)/i.test(subject)) return null;
  const address = text.match(/^Final-Recipient:\s*rfc822;\s*<?([^\s>]+@[^\s>]+)>?/im)?.[1]
    ?? text.match(/^Original-Recipient:\s*rfc822;\s*<?([^\s>]+@[^\s>]+)>?/im)?.[1]
    ?? text.match(/<([^\s<>@]+@[^\s<>]+)>\s*:?\s*\n?[^\n]*?(?:550|551|552|553|554|5\.\d\.\d)/i)?.[1]
    ?? text.match(/(?:to|for|recipient|adres)\s*:?\s*<?([^\s<>@]+@[^\s<>]+\.[a-z]{2,})>?/i)?.[1];
  if (!address) return null;
  const status = text.match(/^Status:\s*(\d\.\d+\.\d+)/im)?.[1];
  if (status && !status.startsWith("5")) return null;
  const diagnostic = text.match(/^Diagnostic-Code:\s*(?:smtp;\s*)?(.+)$/im)?.[1]
    ?? text.match(/\b(5\d\d[ -]\d\.\d\.\d.*)$/m)?.[1]
    ?? "adres nie istnieje lub nie przyjmuje poczty";
  return { address: address.toLowerCase().replace(/[.,;]+$/, ""), reason: diagnostic.trim().slice(0, 200) };
}

/** Marks the orders with this address and tells the admin (once per bounce). */
export async function handleBounce(bounce: Bounce): Promise<number> {
  const orders = await orderStore.markEmailBouncedAsync(bounce.address, bounce.reason);
  if (!orders.length) return 0;
  const r = await sendAdminNoticeEmail({
    subject: `E-mail do klienta nie dotarł: ${bounce.address}`,
    lines: [
      `Wiadomość na adres ${bounce.address} wróciła jako niedostarczona.`,
      `Powód: ${bounce.reason}`,
      `Zamówienia: ${orders.map((o) => `${o.recipient_name} (${o.payment_status === "paid" ? "opłacone" : "nieopłacone"})`).join(", ")}`,
      "Klient widzi na stronie zamówienia prośbę o poprawny adres. W panelu możesz zmienić adres sam (przy e-mailu: „zmień”).",
    ],
    link: "/admin",
  });
  if (!r.sent) console.error("[bounce] admin e-mail", r.error);
  return orders.length;
}
