import { describe, expect, it } from "vitest";
import { parseBounce } from "@/lib/email-bounces";
import { customerChangesLeft, songDelivered } from "@/lib/order-email";
import type { OrderRecord } from "@/types/order";

describe("bounces", () => {
  it("reads the failed address from a delivery report", () => {
    const text = "Reporting-MTA: dns; mail16.lh.pl\nFinal-Recipient: rfc822; jan.kowalsky@gmail.com\nAction: failed\nStatus: 5.1.1\nDiagnostic-Code: smtp; 550 5.1.1 The email account that you tried to reach does not exist.";
    expect(parseBounce("Undelivered Mail Returned to Sender", text)).toEqual({ address: "jan.kowalsky@gmail.com", reason: "550 5.1.1 The email account that you tried to reach does not exist." });
  });
  it("ignores delays and ordinary mail", () => {
    expect(parseBounce("Delivery Status Notification (Delay)", "Final-Recipient: rfc822; a@b.pl\nAction: delayed\nStatus: 4.4.1")).toBeNull();
    expect(parseBounce("Dziękuję za piosenkę", "Super, mama płakała")).toBeNull();
  });
});

describe("order e-mail change", () => {
  const order = (o: Partial<OrderRecord>) => o as OrderRecord;
  it("counts the customer's changes", () => {
    expect(customerChangesLeft(order({}))).toBe(3);
    expect(customerChangesLeft(order({ emailChanges: [{ at: "", from: "a", to: "b", by: "klient" }, { at: "", from: "b", to: "c", by: "admin@x.pl" }] }))).toBe(2);
  });
  it("resends only a delivered song", () => {
    expect(songDelivered(order({ paymentStatus: "paid", emailSentAt: "2026-12-12" }))).toBe(true);
    expect(songDelivered(order({ paymentStatus: "pending" }))).toBe(false);
  });
});
