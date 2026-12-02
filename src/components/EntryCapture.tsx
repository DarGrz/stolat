"use client";

import { useEffect } from "react";
import type { EntryInfo } from "@/lib/attribution";

declare global {
  interface Window {
    __slcEntry?: EntryInfo;
  }
}

/** Remembers, in memory only, the first page of this visit (address and referrer) for the order form. */
export function EntryCapture() {
  useEffect(() => {
    if (window.__slcEntry) return;
    window.__slcEntry = {
      search: window.location.search.slice(0, 500),
      referrer: document.referrer.slice(0, 500),
      landing: window.location.pathname.slice(0, 120),
    };
  }, []);
  return null;
}
