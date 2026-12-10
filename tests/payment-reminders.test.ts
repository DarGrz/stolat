import { describe, expect, it } from "vitest";
import { expiryLabel, isQuietHour, needsReminder, reminderDue, reminderTimes } from "@/workflows/reconciliation/payment-reminders";

// Times in UTC; Warsaw is UTC+1 in December.
const at = (iso: string) => new Date(iso);
const base = {
  paymentStatus: "pending" as const,
  fulfillmentStatus: "awaiting_payment" as const,
  createdByAdmin: false,
  paymentReminderAt: undefined as string | undefined,
  paymentReminders: undefined as number | undefined,
  createdAt: "2026-12-02T13:00:00Z", // 14:00 in Warsaw
  email: "klient@example.pl",
  accessTokenEnc: "enc",
};

describe("payment reminders", () => {
  it("plans 30 min after, the next day at 10:00 and at 20:30 Warsaw time", () => {
    const [a, b, c] = reminderTimes(at(base.createdAt));
    expect(a.toISOString()).toBe("2026-12-02T13:30:00.000Z");
    expect(b.toISOString()).toBe("2026-12-03T09:00:00.000Z");
    expect(c.toISOString()).toBe("2026-12-03T19:30:00.000Z");
  });

  it("keeps Warsaw wall-clock time in summer too", () => {
    const [, b] = reminderTimes(at("2026-07-01T10:00:00Z"));
    expect(b.toISOString()).toBe("2026-07-02T08:00:00.000Z");
  });

  it("sends the first one 30 minutes after the order", () => {
    expect(reminderDue(base, [], at("2026-12-02T13:31:00Z"))).toBe(1);
    expect(reminderDue(base, [], at("2026-12-02T13:20:00Z"))).toBeNull();
  });

  it("sends the second the next day at 10:00 and the third at 20:30", () => {
    const one = { ...base, paymentReminderAt: "2026-12-02T13:31:00Z", paymentReminders: 1 };
    expect(reminderDue(one, [], at("2026-12-03T08:55:00Z"))).toBeNull();
    expect(reminderDue(one, [], at("2026-12-03T09:01:00Z"))).toBe(2);
    const two = { ...base, paymentReminderAt: "2026-12-03T09:01:00Z", paymentReminders: 2 };
    expect(reminderDue(two, [], at("2026-12-03T19:00:00Z"))).toBeNull();
    expect(reminderDue(two, [], at("2026-12-03T19:31:00Z"))).toBe(3);
    expect(reminderDue({ ...two, paymentReminders: 3 }, [], at("2026-12-03T21:00:00Z"))).toBeNull();
  });

  it("a night order: the morning reminder is the first, the 10:00 one is skipped", () => {
    const night = { ...base, createdAt: "2026-12-02T22:00:00Z" }; // 23:00 in Warsaw
    const one = { ...night, paymentReminderAt: "2026-12-03T07:05:00Z", paymentReminders: 1 }; // 8:05
    expect(reminderDue(one, [], at("2026-12-03T09:30:00Z"))).toBeNull();
    expect(reminderDue(one, [], at("2026-12-03T19:31:00Z"))).toBe(3);
  });

  it("keeps 6 hours between reminders", () => {
    const late = { ...base, paymentReminderAt: "2026-12-03T06:00:00Z", paymentReminders: 1, createdAt: "2026-12-02T20:00:00Z" };
    // sent on 3.12 at 7:00 Warsaw (a manual case): 10:00 is the same day, so it is skipped too
    expect(reminderDue(late, [], at("2026-12-03T09:30:00Z"))).toBeNull();
  });

  it("never after 48 hours", () => {
    expect(reminderDue({ ...base, paymentReminders: 2, paymentReminderAt: "2026-12-03T09:01:00Z" }, [], at("2026-12-04T13:01:00Z"))).toBeNull();
  });

  it("skips paid, cancelled, panel and test orders, and orders placed again", () => {
    const now = at("2026-12-02T14:00:00Z");
    expect(needsReminder({ ...base, paymentStatus: "paid" }, [], now)).toBe(false);
    expect(needsReminder({ ...base, fulfillmentStatus: "cancelled" }, [], now)).toBe(false);
    expect(needsReminder({ ...base, createdByAdmin: true }, [], now)).toBe(false);
    expect(needsReminder(base, [{ paymentStatus: "paid" }], now)).toBe(false);
    expect(needsReminder(base, [{ paymentStatus: "pending" }], now)).toBe(false);
    expect(needsReminder({ ...base, email: "test@example.com" }, [], now)).toBe(false);
  });

  it("says when the order expires", () => {
    expect(expiryLabel(base.createdAt, at("2026-12-03T19:30:00Z"))).toEqual({ day: "jutro", time: "14:00" });
    expect(expiryLabel("2026-12-02T06:00:00Z", at("2026-12-03T19:30:00Z"))).toEqual({ day: "jutro", time: "7:00" });
    expect(expiryLabel("2026-12-01T22:30:00Z", at("2026-12-03T19:30:00Z"))).toEqual({ day: "dziś", time: "23:30" });
  });
});

describe("isQuietHour", () => {
  it("is quiet from 22:00 to 8:00 in Warsaw", () => {
    expect(isQuietHour(new Date("2026-12-02T21:30:00Z"))).toBe(true); // 22:30
    expect(isQuietHour(new Date("2026-12-02T06:30:00Z"))).toBe(true); // 7:30
    expect(isQuietHour(new Date("2026-12-02T07:00:00Z"))).toBe(false); // 8:00
    expect(isQuietHour(new Date("2026-12-02T15:00:00Z"))).toBe(false);
  });
});
