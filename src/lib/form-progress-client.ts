"use client";

/**
 * The order form's progress (lib/form-progress), from the browser: one id per page load (the
 * same when the form is closed and opened again), the furthest step sent once.
 */
declare global {
  interface Window {
    __slcForm?: { id: string; furthest: number };
  }
}

function form() {
  window.__slcForm ??= { id: crypto.randomUUID(), furthest: 0 };
  return window.__slcForm;
}

/** The id the order is sent with (checkout marks the record as sent). */
export function formProgressId(): string | undefined {
  return typeof window === "undefined" ? undefined : window.__slcForm?.id;
}

/** The customer reached `step` (1 = the occasion chosen, the form counts as started). */
export function reportFormStep(step: number): void {
  if (typeof window === "undefined" || step < 1) return;
  const f = form();
  if (step <= f.furthest) return;
  f.furthest = step;
  const body = JSON.stringify({ id: f.id, step, entry: window.__slcEntry });
  if (!navigator.sendBeacon?.("/api/form-progress", new Blob([body], { type: "application/json" }))) {
    fetch("/api/form-progress", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }
}
