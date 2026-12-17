import type { Metadata, Route } from "next";
import Link from "next/link";

import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import type { ManagementApi } from "@/core/management/management-api";
import { find, load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { RolesEditor } from "../../../roles-editor";
import { replaceRoles } from "../../actions";
import { userById } from "../data";
import { callName } from "../words";
import { OrganizationFilter } from "./organization-filter";

export const metadata: Metadata = { title: "Roles" };

/**
 * The roles the person holds and everything they grant, API by API. The Management API lists the roles held, not
 * how each came to be held (by an operator or through a directory group), so the tab does not say it. What they may do
 * is shown everywhere, or within one of their organizations (`?organization=`), where the roles given there count too.
 */
export default async function UserRolesPage({
  params,
  searchParams,
}: {
  params: Promise<{ userId: string }>;
  searchParams: Promise<{ organization?: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:roles")) {
    return <Restricted scope="read:roles" what="roles" />;
  }
  const [{ userId }, { organization: asked }] = await Promise.all([params, searchParams]);
  const canChange = operator.can("update:roles");
  const organizations = operator.can("read:organizations") ? await find(api.users.organizations(userId)) : [];
  // Only one of theirs: any other id names nothing they belong to, so the card shows everywhere.
  const within = organizations.find((organization) => organization.id === asked);
  const [user, held, permissions, all] = await Promise.all([
    userById(userId),
    find(api.users.roles(userId)),
    find(api.users.permissions(userId, within?.id)),
    canChange ? load(api.roles.list({ perPage: 100 })) : null,
  ]);
  const name = callName(user);
  const apis = operator.can("read:resource_servers")
    ? await apiNames(api, new Set(permissions.map((permission) => permission.resource_server_id)))
    : new Map<string, string>();
  const rows = permissions.toSorted(
    (a, b) =>
      a.resource_server_identifier.localeCompare(b.resource_server_identifier) || a.value.localeCompare(b.value),
  );

  return (
    <>
      <Card
        title="Roles"
        description={`${name} holds what these roles grant, on every API that enforces roles.`}
        actions={
          all !== null && all.items.length > 0 ? (
            <RolesEditor
              title={`Change ${name}'s roles`}
              intro="What they hold decides what their tokens may carry, on every API that enforces roles. A change applies from their next token."
              roles={all.items}
              held={held.map((role) => role.id)}
              save={replaceRoles.bind(null, userId)}
            />
          ) : null
        }
      >
        {!canChange ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:roles</code>, which changing these needs.
          </Notice>
        ) : null}
        {held.length === 0 ? (
          <EmptyState title="No roles">
            {all !== null && all.items.length === 0
              ? "No role exists yet: create one under Roles, then give it here."
              : `${name} holds no permission on any API that enforces roles.`}
          </EmptyState>
        ) : (
          <ul className="cl-badges" aria-label="Roles held">
            {held.map((role) => (
              <li key={role.id}>
                <Link href={`/roles/${encodeURIComponent(role.id)}` as Route} className="cl-badge cl-badge-link">
                  {role.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card
        title={within === undefined ? `What ${name} may do` : `What ${name} may do in ${within.display_name}`}
        description={
          within === undefined
            ? "Every permission these roles grant, and which role grants it."
            : `When a request names ${within.display_name}: what their roles grant, with the roles given them there.`
        }
        actions={
          organizations.length > 0 ? (
            <OrganizationFilter
              organizations={organizations.map((organization) => ({
                id: organization.id,
                name: organization.display_name,
              }))}
            />
          ) : undefined
        }
        flush
      >
        {rows.length === 0 ? (
          <EmptyState title="No permissions">
            {held.length === 0 ? "Without a role, nothing is granted." : "The roles held grant nothing yet."}
          </EmptyState>
        ) : (
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">Permission</th>
                  <th scope="col">Granted by</th>
                  <th scope="col">API</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((permission) => (
                  <tr key={`${permission.resource_server_id}:${permission.value}`}>
                    <td>
                      <span className="cl-mono">{permission.value}</span>
                      {permission.description !== "" ? <span className="cl-sub">{permission.description}</span> : null}
                    </td>
                    <td>
                      <span className="cl-badges">
                        {permission.roles.map((role) => (
                          <Badge key={role.id}>{role.name}</Badge>
                        ))}
                      </span>
                    </td>
                    <td>
                      <Link href={`/apis/${encodeURIComponent(permission.resource_server_id)}` as Route}>
                        {apis.get(permission.resource_server_id) ?? (
                          <span className="cl-mono">{permission.resource_server_identifier}</span>
                        )}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

/** The names of the APIs the permissions are on, read once each; one that cannot be read keeps its identifier. */
async function apiNames(api: ManagementApi, ids: ReadonlySet<string>): Promise<Map<string, string>> {
  const settled = await Promise.allSettled(
    [...ids].map(async (id) => [id, (await api.resourceServers.get(id)).name] as const),
  );

  return new Map(settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])));
}
