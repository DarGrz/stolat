export const APP_CONFIG = {
  brandName: "StoLatCi.pl",
  tagline: "Nie składaj życzeń. Zaśpiewaj je!",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "spiewam@stolatci.pl",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://stolatci.pl",
  productName: "Personalizowana piosenka z animowanym teledyskiem",
  priceGrosze: Number(process.env.NEXT_PUBLIC_PRODUCT_PRICE_GROSZE || 2900),
  currency: "PLN" as const,
  termsVersion: "2026-11-29",
  musicProvider: process.env.MUSIC_PROVIDER || "mock",
};

export function formatPricePln(grosze: number = APP_CONFIG.priceGrosze): string {
  return `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;
}

/** Dane sprzedawcy / administratora danych (wymagane w regulaminie i polityce prywatności). */
export const LEGAL_ENTITY = {
  name: "Dariusz Grzegorczyk",
  street: "Osiedle Oświecenia 57/12",
  postalCode: "31-636",
  city: "Kraków",
  country: "Polska",
  nip: "6782978644",
  email: "spiewam@stolatci.pl",
} as const;

export const LEGAL_ADDRESS = `${LEGAL_ENTITY.street}, ${LEGAL_ENTITY.postalCode} ${LEGAL_ENTITY.city}`;
