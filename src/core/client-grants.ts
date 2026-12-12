import type { Client, ClientGrant, ResourceServer } from "@/core/management/schemas";

/**
 * Client grants, as the dashboard shows them: what a machine application may ask an API for, as itself (the client
 * credentials grant). An application's APIs tab and an API's machine applications tab are the same pairs seen from
 * either side, each pair with its grant or none.
 */

/** One API an application could be granted, and what it holds there now. */
export type ApiGrantRow = Readonly<{ api: ResourceServer; grant: ClientGrant | null }>;

/** One application an API could be granted to, and what it holds there now. */
export type ApplicationGrantRow = Readonly<{ client: Client; grant: ClientGrant | null }>;

/** Whether an application can redeem a grant at all: only through the client credentials grant. */
export function usesClientCredentials(client: Pick<Client, "grant_types">): boolean {
  return client.grant_types.includes("client_credentials");
}

/**
 * Every API, by name, beside the application's grant there. A grant whose API is not among `apis` (one the operator
 * did not page to) is left out rather than shown without its permissions.
 */
export function apiGrantRows(apis: readonly ResourceServer[], grants: readonly ClientGrant[]): ApiGrantRow[] {
  const byApi = new Map(grants.map((grant) => [grant.resource_server_id, grant]));

  return [...apis]
    .sort((a, b) => Number(a.is_system) - Number(b.is_system) || a.name.localeCompare(b.name))
    .map((api) => ({ api, grant: byApi.get(api.id) ?? null }));
}

/**
 * The applications an API could be granted to: every machine application, and any other that still holds a grant
 * there (its grant types changed since), so nothing granted is hidden. Granted first, then by name.
 */
export function applicationGrantRows(
  clients: readonly Client[],
  grants: readonly ClientGrant[],
): ApplicationGrantRow[] {
  const byClient = new Map(grants.map((grant) => [grant.client_id, grant]));

  return clients
    .filter((client) => usesClientCredentials(client) || byClient.has(client.client_id))
    .map((client) => ({ client, grant: byClient.get(client.client_id) ?? null }))
    .sort((a, b) => Number(b.grant !== null) - Number(a.grant !== null) || a.client.name.localeCompare(b.client.name));
}

/** Whether going from `previous` to `next` takes a scope away: Clavia then revokes the tokens held on that API. */
export function narrows(previous: readonly string[], next: readonly string[]): boolean {
  const kept = new Set(next);

  return previous.some((scope) => !kept.has(scope));
}

/** The scopes a grant records that its API no longer defines: kept by Clavia, carried by no token. */
export function lapsedScopes(grant: Pick<ClientGrant, "scopes" | "grantable">): string[] {
  const grantable = new Set(grant.grantable);

  return grant.scopes.filter((scope) => !grantable.has(scope));
}

/**
 * The shell command that writes a grant, the one way to grant a system API: `--audience` names the API, `--scope`
 * the scopes (`""` grants none).
 */
export function grantCommand(clientId: string, audience: string, scopes: readonly string[]): string {
  return `clavia clients:grant ${clientId} --audience ${audience} --scope "${scopes.join(" ")}"`;
}
