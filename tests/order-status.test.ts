import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OrderStatusClient, type OrderMedia } from "@/components/order/OrderStatusClient";
import type { OrderRecord } from "@/types/order";

const order: Omit<OrderRecord, "email" | "tokenHash"> = {
  id: "test",
  occasionType: "urodziny",
  recipientName: "Kasia",
  musicStyle: "auto",
  mood: "wesola",
  wantsInvoice: false,
  amountGrosze: 2900,
  currency: "PLN",
  paymentStatus: "paid",
  fulfillmentStatus: "generating_assets",
  invoiceStatus: "pending",
  allowPublicDistribution: true,
  termsVersion: "test",
  createdAt: "2026-01-01",
  updatedAt: "2026-01-01",
};

const media: OrderMedia = {
  previewUrl: "https://example.com/preview",
  videoUrl: "https://example.com/video",
  mp3Url: "https://example.com/song",
  thumbnailUrl: "https://example.com/image",
  youtubeUrl: "https://youtube.com/watch?v=test",
};

describe("order status", () => {
  it("shows an approximate time while a paid order is in progress", () => {
    const html = renderToStaticMarkup(createElement(OrderStatusClient, { token: "test", initialOrder: order, media: null }));
    expect(html).toContain("Przybliżony czas realizacji:");
    expect(html).toContain("zazwyczaj kilka minut");
    expect(html).toContain("do 48 godzin");
  });

  it("keeps the preview and download links without showing a waiting estimate when completed", () => {
    const html = renderToStaticMarkup(createElement(OrderStatusClient, { token: "test", initialOrder: { ...order, fulfillmentStatus: "completed" }, media }));
    expect(html).toContain("https://example.com/preview");
    expect(html).toContain("https://example.com/video");
    expect(html).toContain("https://example.com/song");
    expect(html).toContain("https://youtube.com/watch?v=test");
    expect(html).not.toContain("Przybliżony czas realizacji:");
  });

  it("does not claim a failed order is still being created", () => {
    const html = renderToStaticMarkup(createElement(OrderStatusClient, { token: "test", initialOrder: { ...order, fulfillmentStatus: "failed" }, media: null }));
    expect(html).toContain("Coś poszło nie tak");
    expect(html).not.toContain("Twoja piosenka powstaje");
    expect(html).not.toContain("Przybliżony czas realizacji:");
  });
});
