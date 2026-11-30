"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { META_PIXEL_ID, isMetaPixelPublicPath, loadMetaPixel } from "@/lib/meta-pixel";

export function MetaPixel({ allowed }: { allowed: boolean }) {
  const pathname = usePathname();
  const lastPage = useRef<string | null>(null);

  useEffect(() => {
    if (!allowed || !isMetaPixelPublicPath(pathname)) {
      window.fbq?.("consent", "revoke");
      lastPage.current = null;
      return;
    }
    let active = true;
    void loadMetaPixel().then((pixel) => {
      if (!active) return;
      pixel("consent", "grant");
      if (lastPage.current !== pathname) {
        pixel("trackSingle", META_PIXEL_ID, "PageView");
        lastPage.current = pathname;
      }
    }).catch((error: unknown) => console.error("[meta] Pixel:", error));
    return () => { active = false; };
  }, [allowed, pathname]);

  return null;
}
