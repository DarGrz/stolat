import type { OrderRecord } from "@/types/order";

const globalForStore = globalThis as unknown as {
  __stolatciOrders?: Map<string, OrderRecord>;
  __stolatciWebhookIds?: Set<string>;
};

const ordersMap = globalForStore.__stolatciOrders ?? new Map<string, OrderRecord>();
const webhookIds = globalForStore.__stolatciWebhookIds ?? new Set<string>();

if (process.env.NODE_ENV !== "production") {
  globalForStore.__stolatciOrders = ordersMap;
  globalForStore.__stolatciWebhookIds = webhookIds;
}

export const orderStore = {
  save(order: OrderRecord): OrderRecord {
    ordersMap.set(order.tokenHash, order);
    return order;
  },
  findByTokenHash(tokenHash: string): OrderRecord | null {
    return ordersMap.get(tokenHash) ?? null;
  },
  listAll(): OrderRecord[] {
    return Array.from(ordersMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  },
  hasProcessedWebhook(eventId: string): boolean {
    return webhookIds.has(eventId);
  },
  markWebhookProcessed(eventId: string): void {
    webhookIds.add(eventId);
  },
};
