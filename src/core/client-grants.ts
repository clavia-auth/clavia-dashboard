import type { Client, ClientGrant, GrantSubject, ResourceServer, UserAccess } from "@/core/management/schemas";

/**
 * Client grants, as the dashboard shows them. A **client grant** is what a machine application may ask an API for, as
 * itself (the client credentials grant). A **user grant** is what an application may carry on an API when it acts for
 * a person (the code and device grants), read once the API's `user_access` is `granted` (Clavia's
 * `docs/design/user-grants.md`). An application's APIs tab and an API's applications tabs are the same pairs seen from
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

const DEVICE_CODE = "urn:ietf:params:oauth:grant-type:device_code";

/** Whether an application acts for people, and so could use a user grant: through the code or the device grant. */
export function actsForPeople(client: Pick<Client, "grant_types">): boolean {
  return client.grant_types.includes("authorization_code") || client.grant_types.includes(DEVICE_CODE);
}

/** Whether an application can use a grant of that kind at all. */
export function canUse(client: Pick<Client, "grant_types">, subject: GrantSubject): boolean {
  return subject === "client" ? usesClientCredentials(client) : actsForPeople(client);
}

/**
 * Whether an application may reach an API at all: one that registered itself, which nobody checked, only an API that
 * accepts such applications. Clavia refuses a user grant for one elsewhere.
 */
export function mayReach(
  client: Pick<Client, "registration">,
  api: Pick<ResourceServer, "allow_openly_registered_clients">,
): boolean {
  return client.registration?.access !== "open" || api.allow_openly_registered_clients;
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
 * The applications an API could be granted to: every application that can use a grant of that kind (a machine one for
 * a client grant, one acting for people for a user grant), and any other that still holds one there (its grant types
 * changed since), so nothing granted is hidden. Granted first, then by name.
 */
export function applicationGrantRows(
  clients: readonly Client[],
  grants: readonly ClientGrant[],
  subject: GrantSubject = "client",
): ApplicationGrantRow[] {
  const byClient = new Map(grants.map((grant) => [grant.client_id, grant]));

  return clients
    .filter((client) => canUse(client, subject) || byClient.has(client.client_id))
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
 * The shell command that writes a grant, the one way to grant a system API (`bin/clavia` in Clavia's directory): `--audience` names the API, `--scope`
 * the scopes (`""` grants none), and `--for-people` makes it a user grant.
 */
export function grantCommand(
  clientId: string,
  audience: string,
  scopes: readonly string[],
  subject: GrantSubject = "client",
): string {
  const forPeople = subject === "user" ? " --for-people" : "";

  return `bin/clavia clients:grant ${clientId} --audience ${audience}${forPeople} --scope "${scopes.join(" ")}"`;
}

/** The shell command that chooses which applications may act for people on an API, the one way for a system API. */
export function userAccessCommand(audience: string, access: UserAccess): string {
  return `bin/clavia apis:user-access ${audience} ${access}`;
}

/**
 * The applications that would lose access if the API admitted only granted ones: every row acting for people there
 * with no user grant. Switching revokes the tokens they hold there for people.
 */
export function losingAccess(rows: readonly ApplicationGrantRow[]): Client[] {
  return rows.filter((row) => row.grant === null && actsForPeople(row.client)).map((row) => row.client);
}
