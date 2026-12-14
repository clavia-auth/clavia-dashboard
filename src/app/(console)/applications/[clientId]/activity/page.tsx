import type { Metadata, Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { Badge, Button, Card, EmptyState, StatusChip } from "@/components/clavia";
import { auditNames } from "@/server/audit-names";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { byWhom, eventMark, whatHappened } from "./what-happened";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/**
 * The latest events about the application, newest first: what happened through it (tokens it was issued, what people
 * allowed it) and what was done to it (its changes, its secret, its grants). The audit log, filtered on it, holds the
 * rest.
 */
export default async function ApplicationActivityPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { clientId } = await params;
  const [client, through, changes] = await Promise.all([
    applicationById(clientId),
    find(api.auditEvents.list({ perPage: LATEST, clientId })),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "client", id: clientId } })),
  ]);
  const events = [...new Map([...through.items, ...changes.items].map((event) => [event.id, event])).values()]
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    .slice(0, LATEST);
  const more = through.total + changes.total > events.length;
  const names = await auditNames(events, api, operator);
  const id = encodeURIComponent(clientId);

  return (
    <Card
      title="Activity"
      description={`Tokens issued to ${client.name}, what people allowed it, and the changes made to it, newest first.`}
      actions={
        <Button variant="quiet" size="sm" href={`/audit?client_id=${id}` as Route}>
          Open in the audit log
        </Button>
      }
      flush
    >
      {events.length === 0 ? (
        <EmptyState title="Nothing recorded">{`Nothing about ${client.name} is in the audit log yet.`}</EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Event</th>
                  <th scope="col">What happened</th>
                  <th scope="col">From</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => {
                  const mark = eventMark(event);
                  const by = byWhom(event, clientId, names);

                  return (
                    <tr key={event.id}>
                      <td className="cl-nowrap">
                        <RelativeTime value={event.occurred_at} />
                      </td>
                      <td>
                        {mark.kind === "state" ? (
                          <StatusChip state={mark.state}>{mark.label}</StatusChip>
                        ) : (
                          <Badge>{mark.label}</Badge>
                        )}
                      </td>
                      <td>
                        {whatHappened(event, names)}
                        {by !== null ? <span className="cl-sub">{by}</span> : null}
                      </td>
                      <td>
                        {event.client_address !== null ? (
                          <span className="cl-mono">{event.client_address}</span>
                        ) : (
                          <span className="cl-muted">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="cl-pager">
            <span>
              {more ? `The latest ${events.length} events. ` : null}
              The audit log has them all: <Link href={`/audit?client_id=${id}` as Route}>
                what happened through it
              </Link>{" "}
              and <Link href={`/audit?target_type=client&target_id=${id}` as Route}>the changes made to it</Link>.
            </span>
          </div>
        </>
      )}
    </Card>
  );
}
