import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { APP_CONFIG, formatPricePln } from "@/lib/config";
import { CONSENT_DEFAULT_SCRIPT } from "@/lib/consent";
import { CookieConsent } from "@/components/consent/CookieConsent";
import { EntryCapture } from "@/components/EntryCapture";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.siteUrl),
  title: {
    default: "StoLatCi.pl – Zwykłe życzenia przemijają. Ta piosenka zostaje.",
    template: "%s | StoLatCi.pl",
  },
  description:
    `Zamiast kolejnego bukietu podaruj piosenkę. Wyjątkowy prezent za jedyne ${formatPricePln()} — spersonalizowany utwór z teledyskiem na urodziny, imieniny i inne okazje.`,
  openGraph: {
    type: "website",
    locale: "pl_PL",
    url: APP_CONFIG.siteUrl,
    siteName: "StoLatCi.pl",
    title: "StoLatCi.pl – Zwykłe życzenia przemijają. Ta piosenka zostaje.",
    description:
      `Mniej niż koszt bukietu kwiatów. Znacznie więcej emocji. ${formatPricePln()} za wspomnienie, które pozostanie na lata — spersonalizowana piosenka z teledyskiem.`,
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
      </head>
      <body className="antialiased selection:bg-[#d8b06a]/30 selection:text-white">
        {children}
        <CookieConsent />
        <EntryCapture />
      </body>
    </html>
  );
}
