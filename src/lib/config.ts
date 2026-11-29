export const APP_CONFIG = {
  brandName: "StoLatCi.pl",
  tagline: "Nie składaj życzeń. Zaśpiewaj je!",
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "spiewam@stolatci.pl",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://stolatci.pl",
  productName: "Personalizowana piosenka z animowanym teledyskiem",
  priceGrosze: Number(process.env.NEXT_PUBLIC_PRODUCT_PRICE_GROSZE || 2900),
  currency: "PLN" as const,
  termsVersion: "2026-11-01",
  musicProvider: process.env.MUSIC_PROVIDER || "mock",
};

export function formatPricePln(grosze: number = APP_CONFIG.priceGrosze): string {
  return `${(grosze / 100).toFixed(2).replace(".", ",")} zł`;
}
