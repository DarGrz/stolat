/** StoLatCi's own Pixel (the older 1324995137950790 belongs to Wizaro). */
export const META_PIXEL_ID = "1593550866158673";

type PixelFunction = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: PixelFunction;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: PixelFunction;
    _fbq?: PixelFunction;
  }
}

let pixelPromise: Promise<PixelFunction> | undefined;

export function loadMetaPixel(): Promise<PixelFunction> {
  if (pixelPromise) return pixelPromise;
  const pending = new Promise<PixelFunction>((resolve, reject) => {
    const pixel = window.fbq;
    if (pixel) {
      reject(new Error("Pixel Meta jest już załadowany przez inny skrypt."));
      return;
    }

    const fbq = ((...args: unknown[]) => {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    }) as PixelFunction;
    fbq.queue = [];
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    window.fbq = fbq;
    window._fbq = fbq;
    fbq("set", "autoConfig", false, META_PIXEL_ID);
    fbq("init", META_PIXEL_ID);

    const script = document.createElement("script");
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    script.onload = () => resolve(fbq);
    script.onerror = () => {
      delete window.fbq;
      delete window._fbq;
      script.remove();
      reject(new Error("Nie udało się załadować Piksela Meta."));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    pixelPromise = undefined;
    throw error;
  });
  pixelPromise = pending;
  return pending;
}

export function isMetaPixelPublicPath(pathname: string): boolean {
  return !["/zamowienie", "/admin", "/api"].some((prefix) =>
    pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}
