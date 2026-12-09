import { describe, expect, it } from "vitest";
import { FORM_STEPS, formFunnel } from "@/lib/form-progress";

describe("order form funnel", () => {
  it("counts everyone who reached a step or went further, and the sent forms", () => {
    const f = formFunnel([
      { furthestStep: 1, submitted: false },
      { furthestStep: 3, submitted: false },
      { furthestStep: 6, submitted: false },
      { furthestStep: 6, submitted: true },
    ]);
    expect(f.started).toBe(4);
    expect(f.reached).toEqual([4, 4, 3, 3, 2, 2, 2]);
    expect(f.sent).toBe(1);
  });

  it("counts a sent form on every step, also when steps were skipped (Christmas tiles)", () => {
    const f = formFunnel([{ furthestStep: 3, submitted: true }]);
    expect(f.reached).toEqual(FORM_STEPS.map(() => 1));
  });

  it("is empty without forms", () => {
    expect(formFunnel([])).toEqual({ started: 0, reached: FORM_STEPS.map(() => 0), sent: 0 });
  });
});
