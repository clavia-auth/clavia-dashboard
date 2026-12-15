import type { Metadata, Route } from "next";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { actorName } from "@/components/audit/actor";
import { ActorLabel } from "@/components/audit/actor-label";
import { Button, Card, EmptyState } from "@/components/clavia";
import { webhookName } from "@/core/webhooks";
import { auditNames } from "@/server/audit-names";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { webhookById } from "../data";
import { whatHappened } from "./what-happened";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/**
 * The latest changes to the webhook, newest first: added, changed, its secret rotated, tested, switched off by Clavia.
 * What it delivered is on Deliveries; the audit log, filtered on it, holds the rest of its own events.
 */
export default async function WebhookActivityPage({ params }: { params: Promise<{ webhookId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { webhookId } = await params;
  const [webhook, events] = await Promise.all([
    webhookById(webhookId),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "webhook", id: webhookId } })),
  ]);
  const names = await auditNames(events.items, api, operator);
  const name = webhookName(webhook);

  return (
    <Card
      title="Activity"
      description="Changes to this webhook, newest first."
      actions={
        <Button
          variant="quiet"
          size="sm"
          href={`/audit?target_type=webhook&target_id=${encodeURIComponent(webhookId)}` as Route}
        >
          Open in the audit log
        </Button>
      }
      flush
    >
      {events.items.length === 0 ? (
        <EmptyState title="Nothing recorded">{`Nothing about ${name} is in the audit log yet.`}</EmptyState>
      ) : (
        <>
          <div className="cl-table-wrap">
            <table className="cl-table">
              <caption className="cl-sr-only">Changes to {name}, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">What happened</th>
                </tr>
              </thead>
              <tbody>
                {events.items.map((event) => (
                  <tr key={event.id}>
                    <td className="cl-nowrap">
                      <RelativeTime value={event.occurred_at} />
                    </td>
                    <td>
                      <ActorLabel name={actorName(event.actor, names)} />
                    </td>
                    <td>{whatHappened(event)}</td>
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
