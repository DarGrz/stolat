import { LandingPage } from "@/components/marketing/LandingPage";
import { PaymentStrip } from "@/components/marketing/PaymentStrip";
import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/config";

// The searches that bring customers (Google Ads search terms): "piosenka na zamówienie",
// "piosenka na prezent", "piosenka na urodziny", "piosenka z imieniem".
const title = "Piosenka na zamówienie z imieniem – prezent | StoLatCi.pl";
const description = "Piosenka z imieniem i Twoimi życzeniami, z teledyskiem. Wyjątkowy prezent na urodziny, imieniny i Święta. Posłuchaj przykładów i zamów online.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  // Ad and campaign links (?gclid=…, ?urodziny) are the same page.
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "pl_PL", url: APP_CONFIG.siteUrl, siteName: "StoLatCi.pl", title, description },
};

const ORGANIZATION_ID = `${APP_CONFIG.siteUrl}/#organizacja`;

/**
 * Who we are and what we sell, for search engines. The organization links our YouTube channel
 * and Facebook page. No rating on the product: aggregateRating goes in only with reviews
 * customers can read on this page (or behind a link from it), with their real count and average.
 */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: "StoLatCi.pl",
      url: APP_CONFIG.siteUrl,
      logo: `${APP_CONFIG.siteUrl}/images/profile-logo.webp`,
      email: APP_CONFIG.supportEmail,
      sameAs: ["https://www.youtube.com/@StoLatCi", "https://www.facebook.com/1434477076423981"],
    },
    {
      "@type": "WebSite",
      name: "StoLatCi.pl",
      url: APP_CONFIG.siteUrl,
      inLanguage: "pl-PL",
      publisher: { "@id": ORGANIZATION_ID },
    },
    {
      "@type": "Product",
      name: APP_CONFIG.productName,
      description,
      image: `${APP_CONFIG.siteUrl}/video/demo-zamowienie-postacie.jpg`,
      url: APP_CONFIG.siteUrl,
      brand: { "@id": ORGANIZATION_ID },
      category: "Prezenty / Personalizowane piosenki",
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <LandingPage payments={<PaymentStrip />} />
    </>
  );
}
