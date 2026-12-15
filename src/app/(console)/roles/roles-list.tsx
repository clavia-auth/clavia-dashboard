import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Button, EmptyState, Pager } from "@/components/clavia";
import type { ListedRole, Page } from "@/core/management/schemas";

/**
 * One page of roles as the list's card shows it: the table and its pager, or why there is nothing to show (no roles
 * yet, as an operator who can create one or one who cannot; or no match for the search, with the way back). Creating
 * one is the page head's button alone: the empty list says what to do, and never offers it a second time.
 */
export function RolesList({
  roles,
  search,
  canCreate,
}: {
  roles: Page<ListedRole>;
  search: string | undefined;
  canCreate: boolean;
}) {
  if (roles.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState title="No match" action={<Button href="/roles">Clear the search</Button>}>
          No role&apos;s name or description contains “{search}”.
        </EmptyState>
      );
    }

    return canCreate ? (
      <EmptyState title="No roles yet">
        Create the first, choose the permissions it grants, then give it to people.
      </EmptyState>
    ) : (
      <EmptyState title="No roles yet">
        Roles appear here once an administrator creates them. Your roles do not grant{" "}
        <code className="cl-word">create:roles</code>, so you can&apos;t add one here.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Roles, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col" className="cl-num">
                Holders
              </th>
              <th scope="col">Notes</th>
              <th scope="col">Created</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {roles.items.map((role) => (
              <RoleRow key={role.id} role={role} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/roles" query={{ q: search }} page={roles.page} perPage={roles.per_page} total={roles.total} />
    </>
  );
}

function RoleRow({ role }: { role: ListedRole }) {
  const href = `/roles/${role.id}` as Route;

  return (
    <tr>
      <td>
        <Link href={href}>
          {role.name}
          {role.description !== "" ? <span className="cl-sub">{role.description}</span> : null}
        </Link>
      </td>
      <td className="cl-num">{role.user_count.toLocaleString("en")}</td>
      <td>
        {role.provisionable ? (
          <Badge outline>Directory may grant it</Badge>
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="cl-sr-only">None</span>
          </>
        )}
      </td>
      <td>
        <RelativeTime value={role.created_at} />
      </td>
      <td>
        <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
