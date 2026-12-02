import { describe, expect, it } from "vitest";
import { adminOrderSchema } from "@/lib/validation/admin-order";

describe("adminOrderSchema", () => {
  it("needs only a name and capitalizes it", () => {
    const parsed = adminOrderSchema.parse({ recipientName: "marek", senderName: "", email: "", hobbies: "" });
    expect(parsed).toMatchObject({
      recipientName: "Marek", occasionType: "urodziny", performers: "random", publish: false, mood: "wesola",
    });
    expect(parsed.email).toBeUndefined();
    expect(parsed.senderName).toBeUndefined();
  });

  it("rejects an invalid e-mail and unknown performers", () => {
    expect(adminOrderSchema.safeParse({ recipientName: "Ola", email: "nope" }).success).toBe(false);
    expect(adminOrderSchema.safeParse({ recipientName: "Ola", performers: "choir" }).success).toBe(false);
  });
});
