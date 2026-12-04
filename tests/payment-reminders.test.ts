import { describe, expect, it } from "vitest";
import { isQuietHour, needsReminder, reminderDue } from "@/workflows/reconciliation/payment-reminders";

const now = new Date("2026-12-02T15:00:00Z"); // 16:00 in Warsaw
const h = (n: number) => new Date(now.getTime() - n * 60 * 60 * 1000).toISOString();
const base = {
  paymentStatus: "pending" as const,
  fulfillmentStatus: "awaiting_payment" as const,
  createdByAdmin: false,
  paymentReminderAt: undefined as string | undefined,
  paymentReminders: undefined as number | undefined,
  createdAt: h(1.5),
  email: "klient@example.pl",
  accessTokenEnc: "enc",
};

describe("payment reminders", () => {
  it("sends the first one hour after the order", () => {
    expect(reminderDue(base, [], now)).toBe(1);
    expect(reminderDue({ ...base, createdAt: h(0.5) }, [], now)).toBeNull();
  });
  it("sends the second after 20 hours and the last chance after 36", () => {
    expect(reminderDue({ ...base, createdAt: h(21), paymentReminderAt: h(20), paymentReminders: 1 }, [], now)).toBe(2);
    expect(reminderDue({ ...base, createdAt: h(19), paymentReminderAt: h(18), paymentReminders: 1 }, [], now)).toBeNull();
    expect(reminderDue({ ...base, createdAt: h(37), paymentReminderAt: h(15), paymentReminders: 2 }, [], now)).toBe(3);
    expect(reminderDue({ ...base, createdAt: h(40), paymentReminderAt: h(3), paymentReminders: 3 }, [], now)).toBeNull();
  });
  it("counts an old order's single reminder as the first", () => {
    expect(reminderDue({ ...base, createdAt: h(22), paymentReminderAt: h(21) }, [], now)).toBe(2);
  });
  it("keeps 6 hours between reminders and stops at 48 hours", () => {
    expect(reminderDue({ ...base, createdAt: h(37), paymentReminderAt: h(2), paymentReminders: 2 }, [], now)).toBeNull();
    expect(reminderDue({ ...base, createdAt: h(49), paymentReminderAt: h(20), paymentReminders: 2 }, [], now)).toBeNull();
  });
  it("never reminds paid, expired or admin orders, or a customer who ordered again", () => {
    expect(needsReminder({ ...base, paymentStatus: "paid" }, [], now)).toBe(false);
    expect(needsReminder({ ...base, fulfillmentStatus: "cancelled" }, [], now)).toBe(false);
    expect(needsReminder({ ...base, createdByAdmin: true }, [], now)).toBe(false);
    expect(needsReminder(base, [{ paymentStatus: "paid" }], now)).toBe(false);
    expect(needsReminder(base, [{ paymentStatus: "pending" }], now)).toBe(false);
    expect(needsReminder({ ...base, email: "test@example.com" }, [], now)).toBe(false);
  });
});

describe("isQuietHour", () => {
  it("is quiet from 22:00 to 8:00 Warsaw time", () => {
    expect(isQuietHour(new Date("2026-12-02T21:30:00Z"))).toBe(true); // 22:30
    expect(isQuietHour(new Date("2026-12-02T06:30:00Z"))).toBe(true); // 7:30
    expect(isQuietHour(new Date("2026-12-02T07:00:00Z"))).toBe(false); // 8:00
    expect(isQuietHour(now)).toBe(false);
  });
});
