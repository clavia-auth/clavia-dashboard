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

import { roleById } from "../data";
import { whatHappened } from "./what-happened";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/** The latest events about the role itself, newest first; the audit log, filtered on it, holds the rest. */
export default async function RoleActivityPage({ params }: { params: Promise<{ roleId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { roleId } = await params;
  const [role, events] = await Promise.all([
    roleById(roleId),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "role", id: roleId } })),
  ]);
  const names = await auditNames(events.items, api, operator);

  return (
    <Card
      title="Activity"
      description={`Everything recorded about ${role.name}, newest first: its creation and every change. Giving it to someone, or taking it away, is on that person's Activity.`}
      actions={
        <Button
          variant="quiet"
          size="sm"
          href={`/audit?target_type=role&target_id=${encodeURIComponent(roleId)}` as Route}
        >
          Open in the audit log
        </Button>
      }
      flush
    >
      {events.items.length === 0 ? (
        <EmptyState title="Nothing recorded">{`Nothing about ${role.name} is in the audit log yet.`}</EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Events about {role.name}, newest first</caption>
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
