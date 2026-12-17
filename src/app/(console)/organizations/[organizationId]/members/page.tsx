import type { Metadata, Route } from "next";
import Link from "next/link";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Button, Card, EmptyState, pageFrom, Pager } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { PeoplePicker } from "../../../people-picker";
import { addMembers, removeMember } from "../../actions";
import { organizationById } from "../data";

export const metadata: Metadata = { title: "Members" };

const PER_PAGE = 25;

/**
 * Who belongs to the organization, a page at a time: each opens their account; their roles within it on a page of
 * their own; and they can be removed, which takes those roles too.
 */
export default async function OrganizationMembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { operator, api } = await signedIn();
  const [{ organizationId }, { page }] = await Promise.all([params, searchParams]);
  const [organization, members] = await Promise.all([
    organizationById(organizationId),
    find(api.organizations.members(organizationId, { page: pageFrom(page), perPage: PER_PAGE })),
  ]);
  const name = organization.display_name;
  const canChange = operator.can("update:organizations");
  const canAdd = canChange && operator.can("read:users");
  const canReadRoles = operator.can("read:roles");
  const base = `/organizations/${organization.id}`;

  return (
    <Card
      title="Members"
      description={`People who belong to ${name}. A request naming it is answered for them alone.`}
      actions={
        canAdd ? (
          <PeoplePicker
            opens="Add members…"
            title={`Add members to ${name}`}
            intro="Search by email and choose one or more people. Each becomes a member; one already a member stays one."
            confirmLabel="Add members"
            give={addMembers.bind(null, organization.id)}
          />
        ) : undefined
      }
      flush
    >
      {members.total === 0 ? (
        <EmptyState title="Nobody belongs to it yet">
          {canAdd
            ? "Add members to let them sign in for it."
            : `An operator who can change organizations adds them. Adding needs update:organizations and read:users.`}
        </EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Members of {name}</caption>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  {canReadRoles || canChange ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {members.items.map((user) => {
                  const who = user.name ?? user.email;

                  return (
                    <tr key={user.id}>
                      <td>
                        <Link href={`/users/${user.id}` as Route}>
                          {who}
                          {user.name !== null ? <span className="cl-sub">{user.email}</span> : null}
                        </Link>
                      </td>
                      {canReadRoles || canChange ? (
                        <td className="cl-row-actions">
                          {canReadRoles ? (
                            <Button
                              size="sm"
                              variant="quiet"
                              href={`${base}/members/${user.id}` as Route}
                              aria-label={`${who}'s roles in ${name}`}
                            >
                              Roles
                            </Button>
                          ) : null}
                          {canChange ? (
                            <ConsequenceButton
                              label="Remove…"
                              accessibleName={`Remove ${who} from ${name}…`}
                              title={`Remove ${who} from ${name}?`}
                              confirmLabel="Remove"
                              action={removeMember.bind(null, organization.id, user.id)}
                            >
                              A request naming {name} is refused for them from then on, and the roles given them within
                              it go. Clavia asks again whether they belong at every refresh, introspection and userinfo
                              call, so their tokens for it stop there. Adding them back gives no role back.
                            </ConsequenceButton>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager
            path={`${base}/members`}
            query={{}}
            page={members.page}
            perPage={members.per_page}
            total={members.total}
          />
        </>
      )}
    </Card>
  );
}
