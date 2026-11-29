import type { MetadataRoute } from "next";
import { APP_CONFIG } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/jak-to-dziala",
    "/przyklady",
    "/faq",
    "/kontakt",
    "/piosenka-urodzinowa",
    "/piosenka-na-imieniny",
    "/regulamin",
    "/polityka-prywatnosci",
  ];

  return routes.map((route) => ({
    url: `${APP_CONFIG.siteUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" ? "daily" : "weekly",
    priority: route === "" ? 1 : 0.8,
  }));
}
