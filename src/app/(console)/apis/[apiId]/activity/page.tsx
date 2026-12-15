import type { Metadata, Route } from "next";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { actorName } from "@/components/audit/actor";
import { ActorLabel } from "@/components/audit/actor-label";
import { describeEvent } from "@/components/audit/describe";
import { Badge, Button, Card, EmptyState } from "@/components/clavia";
import { auditNames } from "@/server/audit-names";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { apiById } from "../data";
import { whatHappened } from "./what-happened";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/**
 * The latest events about the API itself, newest first: its creation, its changes, its fine-grained authorization.
 * The audit trail records grants and tokens against the application, and cannot be filtered by audience, so they are
 * on each application's Activity; the audit log, filtered on the API, holds the rest of its own.
 */
export default async function ApiActivityPage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { apiId } = await params;
  const [resourceServer, events] = await Promise.all([
    apiById(apiId),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "resource_server", id: apiId } })),
  ]);
  const names = await auditNames(events.items, api, operator);
  const audit = `/audit?target_type=resource_server&target_id=${encodeURIComponent(apiId)}` as Route;

  return (
    <Card
      title="Activity"
      description={`Changes to ${resourceServer.name}, newest first. Grants on it and tokens issued for it are on each application's Activity.`}
      actions={
        <Button variant="quiet" size="sm" href={audit}>
          Open in the audit log
        </Button>
      }
      flush
    >
      {events.items.length === 0 ? (
        <EmptyState title="Nothing recorded">{`Nothing about ${resourceServer.name} is in the audit log yet.`}</EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Events about {resourceServer.name}, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Event</th>
                  <th scope="col">What happened</th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {events.items.map((event) => (
                  <tr key={event.id}>
                    <td className="cl-nowrap">
                      <RelativeTime value={event.occurred_at} />
                    </td>
                    <td>
                      <Badge>{describeEvent(event.type).label}</Badge>
                    </td>
                    <td>{whatHappened(event)}</td>
                    <td>
                      <ActorLabel name={actorName(event.actor, names)} />
                    </td>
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
