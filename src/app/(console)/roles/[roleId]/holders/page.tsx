import type { Metadata, Route } from "next";
import Link from "next/link";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { pageFrom } from "@/components/app/pager";
import { Card, EmptyState, Pager } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { takeRole } from "../../actions";
import { roleById } from "../data";
import { AddHoldersDialog } from "./add-holders-dialog";

export const metadata: Metadata = { title: "Holders" };

const PER_PAGE = 25;

/** What taking the role from one person does: contained, and giving it back undoes it. */
const TAKING =
  "Their next token carries none of its permissions, unless another of their roles grants them. Tokens issued before keep their scopes until they expire.";

/**
 * Everyone the role is given to, a page at a time. Clavia's list gives the people only: neither when they came to
 * hold it nor whether an operator or a directory's group gave it, so neither is shown.
 */
export default async function RoleHoldersPage({
  params,
  searchParams,
}: {
  params: Promise<{ roleId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { operator, api } = await signedIn();
  const [{ roleId }, { page }] = await Promise.all([params, searchParams]);
  const [role, holders] = await Promise.all([
    roleById(roleId),
    find(api.roles.holders(roleId, { page: pageFrom(page), perPage: PER_PAGE })),
  ]);
  const canChange = operator.can("update:roles");
  const canAdd = canChange && operator.can("read:users");

  return (
    <Card
      title="Holders"
      description={`Everyone this role is given to. On every API that enforces roles, their tokens carry what ${role.name} grants.`}
      actions={canAdd ? <AddHoldersDialog roleId={role.id} roleName={role.name} /> : undefined}
      flush
    >
      {holders.total === 0 ? (
        <EmptyState title="Nobody holds it">
          {canAdd
            ? "Add holders to give them its permissions."
            : canChange
              ? "Give it from a user's Roles tab."
              : "An operator who can change roles gives it, from here or from a user's page."}
          {role.provisionable ? ` A directory group named “${role.name}” gives it to its members too.` : null}
        </EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Holders of {role.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  {canChange ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {holders.items.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <Link href={`/users/${user.id}` as Route}>
                        {user.name ?? user.email}
                        {user.name !== null ? <span className="cl-sub">{user.email}</span> : null}
                      </Link>
                    </td>
                    {canChange ? (
                      <td className="cl-row-actions">
                        <ConsequenceButton
                          label="Take away…"
                          accessibleName={`Take ${role.name} from ${user.name ?? user.email}…`}
                          title={`Take ${role.name} from ${user.name ?? user.email}?`}
                          confirmLabel="Take away"
                          action={takeRole.bind(null, role.id, user.id)}
                        >
                          {TAKING}
                          {role.provisionable
                            ? ` If a directory group named “${role.name}” gave it, the group gives it back at its next change.`
                            : null}
                        </ConsequenceButton>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager
            path={`/roles/${role.id}/holders`}
            query={{}}
            page={holders.page}
            perPage={holders.per_page}
            total={holders.total}
          />
        </>
      )}
    </Card>
  );
}
