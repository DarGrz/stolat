import { describe, expect, it } from "vitest";
import { isQuietHour, needsReminder } from "@/workflows/reconciliation/payment-reminders";

const now = new Date("2026-12-02T15:00:00Z"); // 16:00 in Warsaw
const base = {
  paymentStatus: "pending" as const,
  createdByAdmin: false,
  paymentReminderAt: undefined,
  createdAt: new Date(now.getTime() - 90 * 60 * 1000).toISOString(),
  email: "klient@example.pl",
  accessTokenEnc: "enc",
};

describe("needsReminder", () => {
  it("reminds an unpaid order between 1 and 24 hours old", () => {
    expect(needsReminder(base, [], now)).toBe(true);
  });

  it("waits the first hour and stops after a day", () => {
    expect(needsReminder({ ...base, createdAt: new Date(now.getTime() - 30 * 60 * 1000).toISOString() }, [], now)).toBe(false);
    expect(needsReminder({ ...base, createdAt: new Date(now.getTime() - 25 * 60 * 60 * 1000).toISOString() }, [], now)).toBe(false);
  });

  it("never reminds twice, paid orders, admin films or a customer who ordered again", () => {
    expect(needsReminder({ ...base, paymentReminderAt: now.toISOString() }, [], now)).toBe(false);
    expect(needsReminder({ ...base, paymentStatus: "paid" }, [], now)).toBe(false);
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
