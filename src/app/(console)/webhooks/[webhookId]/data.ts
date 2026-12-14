import "server-only";

import { cache } from "react";

import type { WebhookDelivery } from "@/core/management/schemas";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The webhook a page is about, read once per request by the layout and its tab. */
export const webhookById = cache(async (webhookId: string) => {
  const { api } = await signedIn();

  return find(api.webhooks.get(webhookId));
});

/**
 * The webhook's latest delivery, for the failing notice to quote what the receiver answers: null when it cannot be
 * read, since the notice says what matters without it.
 */
export async function latestDelivery(webhookId: string): Promise<WebhookDelivery | null> {
  const { api } = await signedIn();
  try {
    const deliveries = await api.webhooks.deliveries(webhookId, { page: 1, perPage: 1 });

    return deliveries.items[0] ?? null;
  } catch {
    return null;
  }
}
