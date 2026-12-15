import { RelativeTime } from "@/components/app/relative-time";
import { describeEvent } from "@/components/audit/describe";
import { EventTime } from "@/components/audit/event-time";
import { EmptyState, Pager, StatusChip } from "@/components/clavia";
import type { Page, WebhookDelivery } from "@/core/management/schemas";
import { deliveryState, FAILURES } from "@/core/webhooks";

/** One page of deliveries, or why there are none. */
export function DeliveriesList({ webhookId, deliveries }: { webhookId: string; deliveries: Page<WebhookDelivery> }) {
  if (deliveries.total === 0) {
    return (
      <EmptyState title="Nothing sent yet">
        Deliveries appear here as events the webhook subscribes to happen. Send a test event from More to see one now.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Deliveries, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Event</th>
              <th scope="col">Status</th>
              <th scope="col" className="cl-num">
                Attempts
              </th>
              <th scope="col">Last answer</th>
              <th scope="col">Sent</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.items.map((delivery) => {
              const state = deliveryState(delivery);

              return (
                <tr key={delivery.id}>
                  <td>
                    <span className="cl-mono">{delivery.event_type}</span>
                    <span className="cl-sub">{describeEvent(delivery.event_type).label}</span>
                  </td>
                  <td>
                    <StatusChip state={state.state}>{state.label}</StatusChip>
                  </td>
                  <td className="cl-num">{delivery.attempts}</td>
                  <td>
                    <LastAnswer delivery={delivery} />
                  </td>
                  <td className="cl-nowrap">
                    <EventTime value={delivery.created_at} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager
        path={`/webhooks/${webhookId}/deliveries`}
        query={{}}
        page={deliveries.page}
        perPage={deliveries.per_page}
        total={deliveries.total}
      />
    </>
  );
}

/** The receiver's last answer (its status code, how long it took) or why there was none, and when Clavia tries again. */
function LastAnswer({ delivery }: { delivery: WebhookDelivery }) {
  const took = delivery.last_duration_ms !== null ? `after ${delivery.last_duration_ms} ms` : null;
  const next =
    delivery.status === "pending" && delivery.next_attempt_at !== null ? (
      <>
        next <RelativeTime value={delivery.next_attempt_at} />
      </>
    ) : null;
  const failure =
    delivery.last_failure !== null && delivery.last_failure !== "status" ? FAILURES[delivery.last_failure] : null;
  const sub = [failure, took].filter((part) => part !== null).join(" · ");

  if (delivery.last_status_code === null && failure === null && next === null) {
    return <span className="cl-muted">—</span>;
  }

  return (
    <>
      {delivery.last_status_code !== null ? <span className="cl-mono">{delivery.last_status_code}</span> : null}
      {sub !== "" || next !== null ? (
        <span className="cl-sub">
          {sub}
          {sub !== "" && next !== null ? " · " : null}
          {next}
        </span>
      ) : null}
    </>
  );
}
