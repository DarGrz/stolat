"use client";

import { openConsentSettings } from "@/lib/consent";

export function CookieSettingsLink({
  className,
  label = "Ustawienia cookies",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <button type="button" onClick={openConsentSettings} className={className}>
      {label}
    </button>
  );
}
