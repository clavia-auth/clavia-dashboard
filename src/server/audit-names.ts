import "server-only";

import type { AuditNames } from "@/components/audit/names";
import type { AuditEvent } from "@/core/management/schemas";
import type { Operator } from "@/core/operator";
import type { ManagementApi } from "@/core/management/management-api";
import { webhookName } from "@/core/webhooks";

export type { AuditNames } from "@/components/audit/names";

/** Ids to name besides those of the events: the ones the audit log's filters carry. */
export type AlsoNamed = Readonly<{
  users?: readonly string[];
  clients?: readonly string[];
  target?: Readonly<{ type: string; id: string }>;
}>;

/**
 * The names behind the ids a page of events mentions — an email for a person, a name for an application, a role, an
 * API, a webhook — looked up in parallel, once each. An id the operator may not read, or that names something since
 * deleted, stays an id. Webhooks are twenty at most, so they are read in one list.
 */
export async function auditNames(
  events: readonly AuditEvent[],
  api: ManagementApi,
  operator: Operator,
  also: AlsoNamed = {},
): Promise<AuditNames> {
  const ids = {
    users: new Set<string>(also.users),
    clients: new Set<string>(also.clients),
    roles: new Set<string>(),
    apis: new Set<string>(),
    webhooks: new Set<string>(),
  };
  const target = (type: string, id: string) => {
    if (type === "user") ids.users.add(id);
    if (type === "client") ids.clients.add(id);
    if (type === "role") ids.roles.add(id);
    if (type === "resource_server") ids.apis.add(id);
    if (type === "webhook") ids.webhooks.add(id);
  };
  for (const event of events) {
    if (event.actor.user_id !== null) ids.users.add(event.actor.user_id);
    if (event.actor.client_id !== null) ids.clients.add(event.actor.client_id);
    if (event.target !== null) target(event.target.type, event.target.id);
  }
  if (also.target !== undefined) target(also.target.type, also.target.id);

  const [users, clients, roles, resourceServers, webhooks] = await Promise.all([
    lookup(operator.can("read:users") ? ids.users : new Set(), async (id) => (await api.users.get(id)).email),
    lookup(operator.can("read:clients") ? ids.clients : new Set(), async (id) => (await api.clients.get(id)).name),
    lookup(operator.can("read:roles") ? ids.roles : new Set(), async (id) => (await api.roles.get(id)).name),
    lookup(
      operator.can("read:resource_servers") ? ids.apis : new Set(),
      async (id) => (await api.resourceServers.get(id)).name,
    ),
    webhookNames(operator.can("read:webhooks") ? ids.webhooks : new Set(), api),
  ]);

  return { users, clients, roles, resourceServers, webhooks };
}

async function lookup(
  ids: ReadonlySet<string>,
  name: (id: string) => Promise<string>,
): Promise<Record<string, string>> {
  const settled = await Promise.allSettled([...ids].map(async (id) => [id, await name(id)] as const));

  return Object.fromEntries(settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])));
}

/** The webhooks among the ids, by name: one read of the list, which holds twenty at most. */
async function webhookNames(ids: ReadonlySet<string>, api: ManagementApi): Promise<Record<string, string>> {
  if (ids.size === 0) return {};
  try {
    const webhooks = await api.webhooks.list();

    return Object.fromEntries(
      webhooks.filter((webhook) => ids.has(webhook.id)).map((webhook) => [webhook.id, webhookName(webhook)]),
    );
  } catch {
    return {};
  }
}
