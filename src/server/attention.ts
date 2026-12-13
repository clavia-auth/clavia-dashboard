import "server-only";

import { type Attention, signingKeyAttention, webhookAttention } from "@/core/attention";
import type { ManagementApi } from "@/core/management/management-api";
import type { Operator } from "@/core/operator";

/**
 * What needs the operator in the sections they can read, by section address, for the navigation's counts. Asked
 * only of the sections their token reaches. A section that cannot be read now (a KMS that holds the keys, Clavia
 * not answering) shows no count rather than failing the page: the section itself says what is wrong.
 */
export async function attentionOf(
  operator: Operator,
  api: ManagementApi,
): Promise<Readonly<Partial<Record<string, Attention>>>> {
  const quietly = <T>(read: () => Promise<T>, rule: (value: T) => Attention | null) => read().then(rule, () => null);

  const [webhooks, keys] = await Promise.all([
    operator.can("read:webhooks") ? quietly(() => api.webhooks.list(), webhookAttention) : null,
    operator.can("read:signing_keys") ? quietly(() => api.signingKeys.list(), signingKeyAttention) : null,
  ]);

  return {
    ...(webhooks ? { "/webhooks": webhooks } : {}),
    ...(keys ? { "/signing-keys": keys } : {}),
  };
}
