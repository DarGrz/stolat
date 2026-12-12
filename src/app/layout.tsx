import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { APP_CONFIG } from "@/lib/config";
import { CONSENT_DEFAULT_SCRIPT } from "@/lib/consent";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { EntryCapture } from "@/components/EntryCapture";

/** Google Ads account tag (Performance Max). */
const GOOGLE_ADS_TAG_ID = "AW-18612013089";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

/** The phone browser bar in the colour of the header (cream). */
export const viewport: Viewport = { themeColor: "#fcf6f0" };

export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.siteUrl),
  title: {
    default: "StoLatCi.pl – Zwykłe życzenia przemijają. Ta piosenka zostaje.",
    template: "%s | StoLatCi.pl",
  },
  description:
    `Zamiast kolejnego bukietu podaruj piosenkę. Wyjątkowy prezent: spersonalizowany utwór z teledyskiem na urodziny, imieniny i inne okazje.`,
  openGraph: {
    type: "website",
    locale: "pl_PL",
    url: APP_CONFIG.siteUrl,
    siteName: "StoLatCi.pl",
    title: "StoLatCi.pl – Zwykłe życzenia przemijają. Ta piosenka zostaje.",
    description:
      `Mniej niż koszt bukietu kwiatów. Znacznie więcej emocji. Wspomnienie, które zostanie na lata: spersonalizowana piosenka z teledyskiem.`,
  },
  // Meta Business: stolatci.pl verified as our domain (Bezpieczeństwo marki → Domeny).
  other: { "facebook-domain-verification": "wcz8p7jz6vp7mle131gz67pualjprg" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className={plusJakartaSans.variable}>
      <head>
        <script
          id="consent-default"
          dangerouslySetInnerHTML={{ __html: CONSENT_DEFAULT_SCRIPT }}
        />
        {/* Google tag for Google Ads, plain in the HTML so Google's tag check finds it; after the
            consent defaults, so it stays "denied" until consent. No page_view of its own: the
            Google tag in GTM sends it and the purchase conversion. */}
        <script async src={`https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_TAG_ID}`} />
        <script
          id="google-ads-tag"
          dangerouslySetInnerHTML={{ __html: `gtag('js', new Date()); gtag('config', '${GOOGLE_ADS_TAG_ID}', { send_page_view: false });` }}
        />
      </head>
      <body className="antialiased selection:bg-[#d8b06a]/30 selection:text-white">
        {children}
        <CookieConsent />
        <EntryCapture />
      </body>
    </html>
  );
}
