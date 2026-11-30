import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OrderStatusClient, pollOrderStatus, type OrderMedia } from "@/components/order/OrderStatusClient";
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

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

  it("waits for a status request to finish before scheduling the next one", async () => {
    vi.useFakeTimers();
    let resolveRequest!: (response: Response) => void;
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
      () => new Promise<Response>((resolve) => { resolveRequest = resolve; }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const onStatus = vi.fn();
    const stop = pollOrderStatus("token", onStatus);

    await vi.advanceTimersByTimeAsync(24_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resolveRequest(new Response(JSON.stringify({ paymentStatus: "paid", fulfillmentStatus: "generating_assets" })));
    await vi.advanceTimersByTimeAsync(0);
    expect(onStatus).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    stop();
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
