import Link from "next/link";

import { Badge, StatusChip } from "@/components/clavia";

import { AuditEventButton } from "./audit-event-dialog";
import { EventTime } from "./event-time";
import type { AuditRow, Named } from "./rows";

/**
 * Events of the audit trail, newest first, as the design system's table: when, the event (a sign-in, a refusal or a
 * failure as a state, anything else as a fact), who acted (and through which application, or why they were refused),
 * what it was done to, from which address; the chevron opens the event whole.
 */
export function AuditLogTable({ rows, caption }: { rows: readonly AuditRow[]; caption: string }) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table cl-audit-table">
        <caption className="cl-sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Event</th>
            <th scope="col">Who</th>
            <th scope="col">To what</th>
            <th scope="col">From</th>
            <th scope="col">
              <span className="cl-sr-only">Open</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="cl-nowrap">
                <EventTime value={row.occurredAt} />
              </td>
              <td>
                {row.mark.kind === "state" ? (
                  <StatusChip state={row.mark.state}>{row.mark.label}</StatusChip>
                ) : (
                  <Badge>{row.mark.label}</Badge>
                )}
              </td>
              <td>
                <NamedCell named={row.who} />
              </td>
              <td>{row.target === null ? <span className="cl-muted">—</span> : <NamedCell named={row.target} />}</td>
              <td>
                {row.from === null ? <span className="cl-muted">—</span> : <span className="cl-mono">{row.from}</span>}
              </td>
              <td>
                <AuditEventButton row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A name in a cell: a link to its page where it has one, what it is on the line under it. */
function NamedCell({ named }: { named: Named }) {
  const label = <span className={named.mono ? "cl-mono" : undefined}>{named.label}</span>;

  return (
    <>
      {named.href !== null ? <Link href={named.href}>{label}</Link> : label}
      {named.sub !== null ? <span className="cl-sub">{named.sub}</span> : null}
    </>
  );
}
