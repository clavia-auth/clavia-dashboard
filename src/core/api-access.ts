import { actsForPeople, mayReach, usesClientCredentials } from "@/core/client-grants";
import type { Client, ClientGrant, ListedRole, ResourceServer, RoleWithPermissions } from "@/core/management/schemas";

/**
 * Who reaches an API, as far as the Management API says: the roles that hold its permissions, the applications that
 * hold a grant on it, and the applications that could get a token for it at all. An API's page asks it before a change
 * that takes something away (removing a permission, deleting the API), so the confirmation names who loses what.
 *
 * Clavia lists the roles granting something on an API (`GET /roles?resource_server=`), each with how many people hold
 * it (`user_count`); a role's permissions are read with the role. These rules work on what the pages read; reading it
 * is the server's.
 */

/** A role holding at least one of an API's permissions: which, and how many people hold the role. */
export type RoleOnApi = Readonly<{ id: string; name: string; values: readonly string[]; holders: number }>;

/** Every role holding a permission of the API, with the values it holds there and its holders, by name. */
export function rolesOnApi(apiId: string, roles: readonly RoleWithPermissions[]): RoleOnApi[] {
  return roles
    .map((role) => ({
      id: role.id,
      name: role.name,
      values: role.permissions
        .filter((permission) => permission.resource_server_id === apiId)
        .map((permission) => permission.value),
      holders: role.user_count,
    }))
    .filter((role) => role.values.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** One application's grant on the API, as itself or for people, with the application's name to show. */
export type GrantOnApi = Readonly<{
  clientId: string;
  name: string;
  subject: ClientGrant["subject_type"];
  scopes: readonly string[];
}>;

/** The grants on an API, each named by its application (its client ID when the operator cannot read it). */
export function grantsOnApi(grants: readonly ClientGrant[], names: Readonly<Record<string, string>>): GrantOnApi[] {
  return grants
    .map((grant) => ({
      clientId: grant.client_id,
      name: names[grant.client_id] ?? grant.client_id,
      subject: grant.subject_type,
      scopes: grant.scopes,
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.subject.localeCompare(b.subject));
}

/** Who holds some of the given permission values: the roles and the grants that hold them, each with which. */
export type PermissionHolders = Readonly<{
  roles: readonly (RoleOnApi & { losing: readonly string[] })[];
  grants: readonly (GrantOnApi & { losing: readonly string[] })[];
}>;

/** The roles and grants holding any of `values`: what removing those permissions takes from them. */
export function holdersOf(
  values: readonly string[],
  roles: readonly RoleOnApi[],
  grants: readonly GrantOnApi[],
): PermissionHolders {
  const removed = new Set(values);

  return {
    roles: roles
      .map((role) => ({ ...role, losing: role.values.filter((value) => removed.has(value)) }))
      .filter((role) => role.losing.length > 0),
    grants: grants
      .map((grant) => ({ ...grant, losing: grant.scopes.filter((scope) => removed.has(scope)) }))
      .filter((grant) => grant.losing.length > 0),
  };
}

/**
 * The applications that can get a token for the API now, and so lose it with the API: a machine application holding a
 * client grant there (and still using the client credentials grant), and an application acting for people that the API
 * admits: holding a user grant when it admits only granted ones, any that reaches it otherwise (an unvetted one only
 * where the API accepts it, a third-party one never on a system API).
 */
export function applicationsWithAccess(
  api: Pick<ResourceServer, "is_system" | "user_access" | "allow_openly_registered_clients">,
  clients: readonly Client[],
  clientGrants: readonly ClientGrant[],
  userGrants: readonly ClientGrant[],
): Client[] {
  const asItself = new Set(clientGrants.map((grant) => grant.client_id));
  const forPeople = new Set(userGrants.map((grant) => grant.client_id));

  return clients.filter((client) => {
    if (asItself.has(client.client_id) && usesClientCredentials(client)) return true;
    if (!actsForPeople(client) || !mayReach(client, api)) return false;
    if (api.is_system && !client.is_first_party) return false;

    return api.user_access === "granted" ? forPeople.has(client.client_id) : true;
  });
}

/**
 * How many people a token for the API could be issued to through their roles, from the roles granting something on it.
 * Clavia counts each role's holders (`user_count`), not the people across roles: someone holding two of them is in both
 * counts. So the people are at least the most any one role has, and at most the holders of every role added up; the
 * two agree when at most one role has holders.
 */
export function peopleThroughRoles(roles: readonly Pick<ListedRole, "user_count">[]): PeopleCount {
  const counts = roles.map((role) => role.user_count);

  return {
    kind: "counted",
    roles: roles.length,
    least: Math.max(0, ...counts),
    most: counts.reduce((sum, count) => sum + count, 0),
  };
}

/**
 * The people who lose access with an API: counted through its roles where the API enforces them, between the bounds
 * {@link peopleThroughRoles} gives; anyone signing in through an application that reaches it where it does not (their
 * roles do not narrow anything there); or unknown, when the operator's roles do not let the dashboard read roles.
 */
export type PeopleCount =
  | Readonly<{ kind: "counted"; roles: number; least: number; most: number }>
  | Readonly<{ kind: "anyone" }>
  | Readonly<{ kind: "unknown"; scope: string }>;

/** What deleting an API takes away: the applications that can get a token for it, or the scope reading them needs; and the people. */
export type AccessAtStake = Readonly<{
  applications: Readonly<{ count: number; complete: boolean }> | Readonly<{ unknown: string }>;
  people: PeopleCount;
}>;

/** "1 application", "1,204 people", "at least 500 applications". */
export function counted(count: number, one: string, many: string, complete = true): string {
  return `${complete ? "" : "at least "}${count.toLocaleString("en")} ${count === 1 ? one : many}`;
}

/** "12 people", or "between 120 and 148 people" when someone may hold more than one of the roles. */
function peopleWords(people: Extract<PeopleCount, { kind: "counted" }>): string {
  return people.least === people.most
    ? counted(people.most, "person", "people")
    : `between ${people.least.toLocaleString("en")} and ${people.most.toLocaleString("en")} people`;
}

/** Why the people are a range: the roles' holders added up count twice whoever holds two of them. */
function rangeWords(people: Extract<PeopleCount, { kind: "counted" }>): string {
  return people.least === people.most
    ? ""
    : ` Its ${people.roles} roles have ${people.most.toLocaleString("en")} holders between them, and someone holding two counts in both.`;
}

/**
 * What deleting the API stops, in a sentence: the applications and the people who lose access, or what is not known and
 * why. "Tokens for Reports API: 2 applications and 148 people lose access."; "…: 2 applications and between 120 and 148
 * people lose access. Its 3 roles have 148 holders between them, and someone holding two counts in both."
 */
export function deletionStops(name: string, stake: AccessAtStake): string {
  const { applications, people } = stake;
  const apps = "unknown" in applications ? null : applications;
  const appsWords = apps === null ? null : counted(apps.count, "application", "applications", apps.complete);
  const peoplePart = people.kind === "counted" ? peopleWords(people) : null;
  const range = people.kind === "counted" ? rangeWords(people) : "";
  const scopes = [
    ...("unknown" in applications ? [applications.unknown] : []),
    ...(people.kind === "unknown" ? [people.scope] : []),
  ];
  const unread =
    scopes.length === 0
      ? ""
      : ` Your roles do not grant ${[...new Set(scopes)].join(" or ")}, so ${
          apps === null && people.kind === "unknown"
            ? "who loses access is not counted"
            : apps === null
              ? "the applications are not counted"
              : "the people are not counted"
        }.`;

  if (people.kind === "anyone") {
    return appsWords === null
      ? `Tokens for ${name}, for everyone who signs in through an application that reaches it, since it does not enforce roles.${unread}`
      : `Tokens for ${name}: ${appsWords} ${apps?.count === 1 ? "loses" : "lose"} access, and with ${
          apps?.count === 1 ? "it" : "them"
        } everyone who signs in through ${apps?.count === 1 ? "it" : "them"}, since ${name} does not enforce roles.${unread}`;
  }
  if (apps?.count === 0 && apps.complete && people.kind === "counted" && people.most === 0) {
    return `Nothing live: no application can get a token for ${name}, and nobody holds a role granting anything on it.`;
  }
  const parts = [appsWords, peoplePart].filter((part): part is string => part !== null);
  if (parts.length === 0) {
    return `Tokens for ${name}, whoever holds them.${unread}`;
  }
  const one = parts.length === 1 && (apps?.count ?? (people.kind === "counted" ? people.most : 0)) === 1;

  return `Tokens for ${name}: ${parts.join(" and ")} ${one ? "loses" : "lose"} access.${range}${unread}`;
}
