import "server-only";

import { cache } from "react";

import { type GrantOnApi, grantsOnApi, type RoleOnApi, rolesOnApi } from "@/core/api-access";
import { isManagementError } from "@/core/management/errors";
import type { ManagementApi } from "@/core/management/management-api";
import type { RoleWithPermissions } from "@/core/management/schemas";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

/** The API a page is about, read once per request by the layout and its tab. */
export const apiById = cache(async (apiId: string) => {
  const { api } = await signedIn();

  return find(api.resourceServers.get(apiId));
});

/**
 * How many applications hold a grant on the API, as themselves (`client`) and for people (`user`), for the tabs' counts:
 * the total of a one-row page each. Null when the operator cannot read grants or Clavia does not answer, so the page
 * still opens, without the count.
 */
export const grantCounts = cache(async (apiId: string): Promise<{ client: number | null; user: number | null }> => {
  const { operator, api } = await signedIn();
  if (!operator.can("read:client_grants")) {
    return { client: null, user: null };
  }
  const [client, user] = await Promise.all([
    orNull(api.clientGrants.onApi(apiId, { perPage: 1 })),
    orNull(api.userGrants.onApi(apiId, { perPage: 1 })),
  ]);

  return { client: client?.total ?? null, user: user?.total ?? null };
});

/** What Clavia answered, or null when it refused: a count the page can do without. */
export async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (error) {
    if (isManagementError(error)) {
      return null;
    }
    throw error;
  }
}

/** Several reads at a time, never all of them at once: a role's permissions are read one role at a time. */
export async function inBatches<T, R>(items: readonly T[], read: (item: T) => Promise<R>, size = 10): Promise<R[]> {
  const results: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    results.push(...(await Promise.all(items.slice(start, start + size).map(read))));
  }

  return results;
}

/**
 * Every role with what it grants: the list gives none of it, so each role is read on its own, ten at a time, up to the
 * first 500 roles (`complete` says whether there were more).
 */
export async function rolesWithPermissions(
  api: ManagementApi,
): Promise<{ roles: RoleWithPermissions[]; complete: boolean }> {
  const listed = await everyPage((page, perPage) => api.roles.list({ page, perPage }));

  return { roles: await inBatches(listed.items, (role) => api.roles.get(role.id)), complete: listed.complete };
}

/**
 * One part of what the Permissions tab warns about: what was read, and whether it was all of it; or why it was not
 * read, in words the warning shows.
 */
export type Part<T> =
  Readonly<{ status: "read"; items: T[]; complete: boolean }> | Readonly<{ status: "unread"; reason: string }>;

/**
 * Who holds the API's permissions, for the warning that removing one names before it is saved: the roles holding them
 * (with how many people hold each) and the grants on it, each named by its application. A part the operator's roles do
 * not let the dashboard read (`read:roles` for the roles, `read:client_grants` for the grants, which `read:clients`
 * names), or that Clavia did not answer, says so instead, so the page never fails for a warning.
 */
export const holdersOnApi = cache(
  async (apiId: string): Promise<{ roles: Part<RoleOnApi>; grants: Part<GrantOnApi> }> => {
    const { operator, api } = await signedIn();
    const [roles, grants] = await Promise.all([
      operator.can("read:roles")
        ? partOf(readRoles(api, apiId))
        : unread<RoleOnApi>("Your roles do not grant read:roles, so the roles holding it are not listed."),
      operator.can("read:client_grants")
        ? partOf(readGrants(api, apiId, operator.can("read:clients")))
        : unread<GrantOnApi>(
            "Your roles do not grant read:client_grants, so the applications granted it are not listed.",
          ),
    ]);

    return { roles, grants };
  },
);

function unread<T>(reason: string): Part<T> {
  return { status: "unread", reason };
}

async function partOf<T>(read: Promise<{ items: T[]; complete: boolean }>): Promise<Part<T>> {
  try {
    return { status: "read", ...(await read) };
  } catch (error) {
    if (isManagementError(error)) {
      return unread(`Clavia did not say who holds it: ${error.message}`);
    }
    throw error;
  }
}

async function readRoles(api: ManagementApi, apiId: string): Promise<{ items: RoleOnApi[]; complete: boolean }> {
  const { roles, complete } = await rolesWithPermissions(api);
  const counts = await inBatches(rolesOnApi(apiId, roles), async (role) => {
    const holders = await orNull(api.roles.holders(role.id, { perPage: 1 }));

    return [role.id, holders?.total ?? null] as const;
  });

  return { items: rolesOnApi(apiId, roles, Object.fromEntries(counts)), complete };
}

async function readGrants(
  api: ManagementApi,
  apiId: string,
  canReadClients: boolean,
): Promise<{ items: GrantOnApi[]; complete: boolean }> {
  const [clientGrants, userGrants, clients] = await Promise.all([
    everyPage((page, perPage) => api.clientGrants.onApi(apiId, { page, perPage })),
    everyPage((page, perPage) => api.userGrants.onApi(apiId, { page, perPage })),
    canReadClients ? everyPage((page, perPage) => api.clients.list({ page, perPage })) : null,
  ]);
  const names = Object.fromEntries((clients?.items ?? []).map((client) => [client.client_id, client.name]));

  return {
    items: grantsOnApi([...clientGrants.items, ...userGrants.items], names),
    complete: clientGrants.complete && userGrants.complete,
  };
}
