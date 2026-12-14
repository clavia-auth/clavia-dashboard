import type { Metadata, Route } from "next";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { describeEvent } from "@/components/audit/describe";
import { Badge, Button, Card, EmptyState, StatusChip } from "@/components/clavia";
import { isKind, KIND_LABELS } from "@/core/connections";
import type { AuditEvent } from "@/core/management/schemas";
import { auditNames, type AuditNames } from "@/server/audit-names";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { connectionByName } from "../data";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/** The latest changes to the sign-in method, newest first; the audit log, filtered on it, holds the rest. */
export default async function ConnectionActivityPage({ params }: { params: Promise<{ name: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { name } = await params;
  const [connection, events] = await Promise.all([
    connectionByName(name),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "connection", id: name } })),
  ]);
  const names = await auditNames(events.items, api, operator);

  return (
    <Card
      title="Activity"
      description="Changes to this sign-in method, newest first: who added, changed, switched or refreshed it."
      actions={
        <Button
          variant="quiet"
          size="sm"
          href={`/audit?target_type=connection&target_id=${encodeURIComponent(connection.name)}` as Route}
        >
          Open in the audit log
        </Button>
      }
      flush
    >
      {events.items.length === 0 ? (
        <EmptyState title="Nothing recorded">{`Nothing about ${connection.display_name} is in the audit log yet.`}</EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Changes to this sign-in method, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Event</th>
                  <th scope="col">By</th>
                  <th scope="col">What changed</th>
                </tr>
              </thead>
              <tbody>
                {events.items.map((event) => (
                  <tr key={event.id}>
                    <td className="cl-nowrap">
                      <RelativeTime value={event.occurred_at} />
                    </td>
                    <td>
                      {event.outcome === "failure" ? (
                        <StatusChip state="attention">{describeEvent(event.type).label}: refused</StatusChip>
                      ) : (
                        <Badge>{describeEvent(event.type).label}</Badge>
                      )}
                    </td>
                    <td>{byWhom(event, names)}</td>
                    <td>{whatChanged(event)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {events.total > events.items.length ? (
            <div className="cl-pager">
              <span>{`The latest ${events.items.length} of ${events.total} events. The audit log has them all.`}</span>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

/** Who acted: a person by their address, an application by its name, as far as the operator may read them. */
function byWhom(event: AuditEvent, names: AuditNames): string {
  const { actor } = event;
  switch (actor.kind) {
    case "person":
      return actor.user_id !== null ? (names.users[actor.user_id] ?? actor.user_id) : "A person";
    case "application":
      return actor.client_id !== null ? (names.clients[actor.client_id] ?? actor.client_id) : "An application";
    case "provisioning":
      return "A directory";
    case "system":
      return "The system";
    case "anonymous":
      return "Someone not signed in";
  }
}

/** The fields a change touched, by name (the trail keeps names, never values), the kind it was added as, or nothing. */
function whatChanged(event: AuditEvent): React.ReactNode {
  const { fields, strategy } = event.details;
  if (Array.isArray(fields) && fields.length > 0) {
    return <span className="cl-mono">{fields.join(", ")}</span>;
  }
  if (typeof strategy === "string" && isKind(strategy)) {
    return `Added as ${KIND_LABELS[strategy]}`;
  }

  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="cl-sr-only">Nothing more</span>
    </>
  );
}
