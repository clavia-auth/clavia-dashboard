import "server-only";

import { type AccessAtStake, applicationsWithAccess, type PeopleCount, peopleThroughRoles } from "@/core/api-access";
import type { ManagementApi } from "@/core/management/management-api";
import type { ResourceServer } from "@/core/management/schemas";
import type { Operator } from "@/core/operator";
import { allPages, everyPage } from "@/server/pages";

/**
 * Who loses access when the API is deleted, as the Management API lets it be counted, for the confirmation to say:
 *
 * - **applications**: every application that can get a token for it now (`applicationsWithAccess`): the machine
 *   applications holding a client grant there, and the applications acting for people that it admits (those holding a
 *   user grant when it admits only granted ones, every one that reaches it otherwise). Reads the applications and both
 *   kinds of grant, the first 500 of each.
 * - **people**: where the API enforces roles, everyone holding a role that holds one of its permissions: the roles Clavia
 *   lists for the API (`GET /roles?resource_server=`), every page of them, each with its holders counted
 *   (`user_count`). Clavia counts per role, so a person holding two of them is in both counts; rather than read every
 *   holder to tell them apart, the count is the range that makes true (`peopleThroughRoles`). Where it does not
 *   enforce roles, a person's roles narrow nothing there: anyone signing in through those applications loses it, and
 *   there is no number to give.
 *
 * Each part says which scope it lacks when the operator's roles cannot read it.
 */
export async function accessAtStakeOf(
  api: ManagementApi,
  operator: Operator,
  resourceServer: ResourceServer,
): Promise<AccessAtStake> {
  const [applications, people] = await Promise.all([
    countApplications(api, operator, resourceServer),
    countPeople(api, operator, resourceServer),
  ]);

  return { applications, people };
}

async function countApplications(
  api: ManagementApi,
  operator: Operator,
  resourceServer: ResourceServer,
): Promise<AccessAtStake["applications"]> {
  if (!operator.can("read:clients")) return { unknown: "read:clients" };
  if (!operator.can("read:client_grants")) return { unknown: "read:client_grants" };
  const [clients, clientGrants, userGrants] = await Promise.all([
    everyPage((page, perPage) => api.clients.list({ page, perPage })),
    everyPage((page, perPage) => api.clientGrants.onApi(resourceServer.id, { page, perPage })),
    everyPage((page, perPage) => api.userGrants.onApi(resourceServer.id, { page, perPage })),
  ]);

  return {
    count: applicationsWithAccess(resourceServer, clients.items, clientGrants.items, userGrants.items).length,
    complete: clients.complete && clientGrants.complete && userGrants.complete,
  };
}

async function countPeople(
  api: ManagementApi,
  operator: Operator,
  resourceServer: ResourceServer,
): Promise<PeopleCount> {
  if (!resourceServer.enforce_policies) return { kind: "anyone" };
  if (!operator.can("read:roles")) return { kind: "unknown", scope: "read:roles" };
  const roles = await allPages((page, perPage) => api.roles.list({ resourceServer: resourceServer.id, page, perPage }));

  return peopleThroughRoles(roles);
}
