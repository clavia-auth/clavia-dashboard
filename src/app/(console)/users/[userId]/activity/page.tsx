import type { Metadata, Route } from "next";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { Badge, Button, Card, EmptyState, StatusChip } from "@/components/clavia";
import type { ManagementApi } from "@/core/management/management-api";
import type { AuditEvent } from "@/core/management/schemas";
import type { Operator } from "@/core/operator";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { userById } from "../data";
import { callName } from "../words";
import { type ActivityNames, byWhom, eventMark, whatHappened } from "./what-happened";

export const metadata: Metadata = { title: "Activity" };

const LATEST = 25;

/** The latest events about the person, newest first; the audit log, filtered on them, holds the rest. */
export default async function UserActivityPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const { userId } = await params;
  const [user, events] = await Promise.all([
    userById(userId),
    find(api.auditEvents.list({ perPage: LATEST, target: { type: "user", id: userId } })),
  ]);
  const names = await activityNames(events.items, userId, api, operator);
  const name = callName(user);

  return (
    <Card
      title="Activity"
      description={`Everything recorded about ${name}, newest first: sign-ins, refusals and changes.`}
      actions={
        <Button
          variant="quiet"
          size="sm"
          href={`/audit?target_type=user&target_id=${encodeURIComponent(userId)}` as Route}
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
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Event</th>
                  <th scope="col">What happened</th>
                  <th scope="col">From</th>
                </tr>
              </thead>
              <tbody>
                {events.items.map((event) => {
                  const mark = eventMark(event);
                  const by = byWhom(event, userId, names);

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

/**
 * The names behind the ids the events carry: who acted (when not the person), the applications, and the roles a
 * change gave or took. Looked up once each, in parallel; what the operator may not read, or what was deleted since,
 * stays an id.
 */
async function activityNames(
  events: readonly AuditEvent[],
  userId: string,
  api: ManagementApi,
  operator: Operator,
): Promise<ActivityNames> {
  const users = new Set<string>();
  const clients = new Set<string>();
  const roles = new Set<string>();
  for (const event of events) {
    if (event.actor.user_id !== null && event.actor.user_id !== userId) users.add(event.actor.user_id);
    if (event.actor.client_id !== null) clients.add(event.actor.client_id);
    const client = event.details.client_id;
    if (typeof client === "string") clients.add(client);
    for (const key of ["given", "taken", "roles"]) {
      const ids = event.details[key];
      if (Array.isArray(ids)) ids.forEach((id) => roles.add(id));
    }
  }

  const [userNames, clientNames, roleNames] = await Promise.all([
    lookup(operator.can("read:users") ? users : new Set(), async (id) => (await api.users.get(id)).email),
    lookup(operator.can("read:clients") ? clients : new Set(), async (id) => (await api.clients.get(id)).name),
    lookup(operator.can("read:roles") ? roles : new Set(), async (id) => (await api.roles.get(id)).name),
  ]);

  return { users: userNames, clients: clientNames, roles: roleNames };
}

async function lookup(
  ids: ReadonlySet<string>,
  name: (id: string) => Promise<string>,
): Promise<Record<string, string>> {
  const settled = await Promise.allSettled([...ids].map(async (id) => [id, await name(id)] as const));

  return Object.fromEntries(settled.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])));
}
