import { describe, expect, it } from "vitest";
import { planLoop } from "@/workflows/production/loop-clip";

// Measured on a looped card clip (8 s, motion 8×/s): slow first ~0.6 s and last ~1.3 s.
const MEASURED = [0.70, 0.37, 0.83, 0.88, 0.92, 0.77, 1.09, 1.16, 1.24, 1.05, 1.53, 1.42, 1.47, 1.25, 1.48, 1.46, 1.41, 1.17, 1.52, 1.35, 1.59, 1.12, 1.55, 1.59, 1.77, 1.56, 1.80, 1.98, 2.23, 2.28, 2.76, 3.00, 3.02, 2.99, 3.37, 3.48, 3.33, 2.97, 3.28, 3.12, 3.07, 2.73, 3.04, 2.96, 3.10, 2.65, 2.90, 2.74, 2.54, 1.83, 1.93, 1.58, 1.51, 0.58, 0.69, 0.67, 0.63, 0.30, 0.60, 0.60, 0.58, 0.30, 0.52];

describe("loop clip", () => {
  it("speeds up the slow end and keeps the length", () => {
    const plan = planLoop(MEASURED, 8.04)!;
    expect(plan.tail).toBeGreaterThan(1);
    expect(plan.tail).toBeLessThanOrEqual(2.5);
    expect(plan.middleSpeed).toBeGreaterThanOrEqual(0.75);
    const length = plan.head / 2 + plan.tail / 3 + (8.04 - plan.head - plan.tail) / plan.middleSpeed;
    expect(Math.abs(length - 8.04)).toBeLessThan(0.3);
  });
  it("leaves an evenly moving clip alone", () => {
    expect(planLoop(Array(64).fill(2), 8)).toBeNull();
  });
});
