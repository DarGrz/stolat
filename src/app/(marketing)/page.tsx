import { LandingPage } from "@/components/marketing/LandingPage";
import { PaymentStrip } from "@/components/marketing/PaymentStrip";
import type { Metadata } from "next";
import { APP_CONFIG } from "@/lib/config";

const title = "StoLatCi.pl | Personalizowana piosenka na prezent";
const description = "Podaruj bliskiej osobie piosenkę z animowanym teledyskiem. Gotowy klip obejrzysz na YouTube i udostępnisz jednym linkiem.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { type: "website", locale: "pl_PL", url: APP_CONFIG.siteUrl, siteName: "StoLatCi.pl", title, description },
};

export default function HomePage() {
  return <LandingPage payments={<PaymentStrip />} />;
}
