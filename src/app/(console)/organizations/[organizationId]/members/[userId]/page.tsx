import type { Metadata, Route } from "next";
import Link from "next/link";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, EmptyState, Notice } from "@/components/clavia";
import { find, load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { RolesEditor } from "../../../../roles-editor";
import { replaceMemberRoles } from "../../../actions";
import { organizationById } from "../../data";

export const metadata: Metadata = { title: "Roles" };

/**
 * A member's roles within the organization: given for it alone, they count when a request names it, beside the roles
 * the person holds in the tenant, and never on the tenant's system APIs.
 */
export default async function MemberRolesPage({
  params,
}: {
  params: Promise<{ organizationId: string; userId: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:roles")) {
    return <Restricted scope="read:roles" what="roles" />;
  }
  const { organizationId, userId } = await params;
  const canChange = operator.can("update:roles");
  const [organization, user, held, all] = await Promise.all([
    organizationById(organizationId),
    find(api.users.get(userId)),
    find(api.organizations.memberRoles(organizationId, userId)),
    canChange ? load(api.roles.list({ perPage: 100 })) : null,
  ]);
  const who = user.name ?? user.email;
  const name = organization.display_name;

  return (
    <Card
      title={`${who}'s roles in ${name}`}
      description={`Given within ${name} alone: they count when a request names it, beside the roles ${who} holds everywhere.`}
      actions={
        <div className="cl-inline">
          <Button size="sm" variant="quiet" href={`/users/${user.id}` as Route}>
            Open their account
          </Button>
          {all !== null && all.items.length > 0 ? (
            <RolesEditor
              title={`Change ${who}'s roles in ${name}`}
              intro={`What they hold within ${name} counts when a request names it. A change applies from their next token for it.`}
              roles={all.items}
              held={held.map((role) => role.id)}
              save={replaceMemberRoles.bind(null, organization.id, user.id)}
            />
          ) : null}
        </div>
      }
    >
      {!canChange ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:roles</code>, which changing these needs.
        </Notice>
      ) : null}
      {held.length === 0 ? (
        <EmptyState title="No roles within it">
          {all !== null && all.items.length === 0
            ? "No role exists yet: create one under Roles, then give it here."
            : `${who} holds only the roles they hold everywhere.`}
        </EmptyState>
      ) : (
        <ul className="cl-badges" aria-label={`Roles held within ${name}`}>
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
  );
}
