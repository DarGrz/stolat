import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { APP_CONFIG } from "@/lib/config";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(APP_CONFIG.siteUrl),
  title: {
    default: "StoLatCi.pl – Nie składaj życzeń. Zaśpiewaj je!",
    template: "%s | StoLatCi.pl",
  },
  description:
    "Stwórz wyjątkową piosenkę z personalizowanym teledyskiem na urodziny, imieniny lub dowolną inną okazję. Podaj kilka informacji, a my zajmiemy się resztą.",
  openGraph: {
    type: "website",
    locale: "pl_PL",
    url: APP_CONFIG.siteUrl,
    siteName: "StoLatCi.pl",
    title: "StoLatCi.pl – Nie składaj życzeń. Zaśpiewaj je!",
    description:
      "Wyjątkowy muzyczny prezent dla bliskiej osoby – spersonalizowana piosenka z wokalem i animowanym teledyskiem.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl" className={plusJakartaSans.variable}>
      <body className="antialiased selection:bg-[#d8b06a]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
