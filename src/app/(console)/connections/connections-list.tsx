import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Badge, Button, EmptyState, StatusChip, type State } from "@/components/clavia";
import { applicationCount, KIND_LABELS, METHOD_STATE_LABELS, type MethodState, methodState } from "@/core/connections";
import type { Connection } from "@/core/management/schemas";

/** How each state shows: offered, a fact to note, or something to finish. */
export const METHOD_STATE_CHIPS: Readonly<Record<MethodState, State>> = {
  on: "in-place",
  off: "recommended",
  "needs-setup": "attention",
};

/** A sign-in method and how many applications offer it; null when the operator's roles cannot read applications. */
export type MethodRow = Readonly<{ connection: Connection; applications: number | null }>;

/**
 * The sign-in methods as the list's card shows them: a table whose name opens the method, or why it is empty. There
 * is no switch here: a method is switched off from its page, through a confirmation that says what stops.
 */
export function ConnectionsList({
  rows,
  total,
  filtered,
}: {
  rows: readonly MethodRow[];
  total: number;
  filtered: boolean;
}) {
  if (rows.length === 0) {
    return filtered ? (
      <EmptyState title="No match" action={<Button href="/connections">Show every sign-in method</Button>}>
        No sign-in method matches the name or the kind chosen.
      </EmptyState>
    ) : (
      <EmptyState title="No sign-in methods">Add a password pool to start.</EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Sign-in methods</caption>
          <thead>
            <tr>
              <th scope="col">Sign-in method</th>
              <th scope="col">Kind</th>
              <th scope="col">State</th>
              <th scope="col">In use</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <MethodRowView key={row.connection.name} row={row} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="cl-pager">
        <span>
          {rows.length === total
            ? `${total} sign-in ${total === 1 ? "method" : "methods"}`
            : `${rows.length} of ${total} sign-in methods`}
        </span>
      </div>
    </>
  );
}

function MethodRowView({ row: { connection, applications } }: { row: MethodRow }) {
  const href = `/connections/${encodeURIComponent(connection.name)}` as Route;
  const state = methodState(connection);

  return (
    <tr>
      <td>
        {/* The name is part of the link, so the method is found by either. */}
        <Link href={href}>
          {connection.display_name}
          <span className="cl-sub cl-mono">{connection.name}</span>
        </Link>
      </td>
      <td>
        <Badge>{KIND_LABELS[connection.strategy]}</Badge>
      </td>
      <td>
        <StatusChip state={METHOD_STATE_CHIPS[state]}>{METHOD_STATE_LABELS[state]}</StatusChip>
      </td>
      <td>
        {applications === null ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="cl-sr-only">Not known: reading applications needs read:clients</span>
          </>
        ) : (
          <InUse count={applications} domain={connection.is_domain_connection} />
        )}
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

/** How many of your applications offer it, and that third-party ones do too when it is a domain sign-in method. */
function InUse({ count, domain }: { count: number; domain: boolean }) {
  if (count === 0) return <>{domain ? "Third-party applications only" : "No application offers it"}</>;

  return (
    <>
      {applicationCount(count)}
      {domain ? <span className="cl-sub">and third-party applications</span> : null}
    </>
  );
}
