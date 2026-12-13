import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Button, EmptyState, Pager, StatusChip, type State } from "@/components/clavia";
import type { Page, User } from "@/core/management/schemas";
import { ACCOUNT_STATUS_LABELS, type AccountStatus, accountStatus, secondFactor } from "@/core/users";

/** How each status shows: in place, a fact to note, or something to look at. */
const STATUS_CHIPS: Readonly<Record<AccountStatus, State>> = {
  active: "in-place",
  deactivated: "recommended",
  unconfirmed: "attention",
};

/**
 * One page of users as the list's card shows it: the table and its pager, or why there is nothing to show (no users
 * yet, as an operator who can create one or one who cannot; or no match for the search, with the way back).
 */
export function UsersList({
  users,
  search,
  canCreate,
}: {
  users: Page<User>;
  search: string | undefined;
  canCreate: boolean;
}) {
  if (users.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState title="No match" action={<Button href="/users">Clear the search</Button>}>
          No user&apos;s email contains “{search}”. The search reads addresses only, not names.
        </EmptyState>
      );
    }

    return canCreate ? (
      <EmptyState title="No users yet">
        Create the first one, or let people sign up through an application whose sign-in method takes sign-ups.
      </EmptyState>
    ) : (
      <EmptyState title="No users yet">
        People appear here once they sign up through an application. Your roles do not grant{" "}
        <code className="cl-word">create:users</code>, so you can&apos;t add anyone here.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Users, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Person</th>
              <th scope="col">Sign-in method</th>
              <th scope="col">Status</th>
              <th scope="col">Second factor</th>
              <th scope="col">Joined</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.items.map((user) => (
              <UserRow key={user.id} user={user} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/users" query={{ q: search }} page={users.page} perPage={users.per_page} total={users.total} />
    </>
  );
}

function UserRow({ user }: { user: User }) {
  const href = `/users/${user.id}` as Route;
  const status = accountStatus(user);
  const factor = secondFactor(user);

  return (
    <tr>
      <td>
        {/* The address is part of the link, so it is found by the address as well as by the name. */}
        <Link href={href}>
          {user.name ?? user.email}
          {user.name !== null ? <span className="cl-sub">{user.email}</span> : null}
        </Link>
      </td>
      <td>
        <Badge mono>{user.connection}</Badge>
      </td>
      <td>
        <StatusChip state={STATUS_CHIPS[status]}>{ACCOUNT_STATUS_LABELS[status]}</StatusChip>
      </td>
      <td>
        {factor ?? (
          <>
            <span aria-hidden="true">—</span>
            <span className="cl-sr-only">None</span>
          </>
        )}
      </td>
      <td>
        <RelativeTime value={user.created_at} />
      </td>
      <td>
        {/* The same link as the name, for the pointer: hidden from assistive technology and the tab order. */}
        <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
