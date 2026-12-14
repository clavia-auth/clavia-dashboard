import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { EmptyState, StatusChip } from "@/components/clavia";
import { eventsSummary } from "@/components/webhooks/events";
import type { Webhook } from "@/core/management/schemas";
import { MAX_WEBHOOKS, webhookName, webhookState, webhookStateWord } from "@/core/webhooks";

/**
 * The webhooks as the list's card shows them: name and address, state, what each hears, when it was added; or why
 * there are none. The head holds Add webhook, so the empty list points at it rather than repeating it.
 */
export function WebhooksList({
  webhooks,
  canCreate,
  now,
}: {
  webhooks: readonly Webhook[];
  canCreate: boolean;
  now: number;
}) {
  if (webhooks.length === 0) {
    return canCreate ? (
      <EmptyState title="No webhooks yet">
        Add one with Add webhook, above, to have audit events sent to a SIEM, a chat or a service of your own.
      </EmptyState>
    ) : (
      <EmptyState title="No webhooks yet">
        Webhooks appear here once an administrator adds them. Adding one needs{" "}
        <code className="cl-word">create:webhooks</code> and <code className="cl-word">read:audit_events</code>, which
        your roles do not both grant.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Webhooks, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Webhook</th>
              <th scope="col">State</th>
              <th scope="col">Events</th>
              <th scope="col">Added</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {webhooks.map((webhook) => {
              const href = `/webhooks/${webhook.id}` as Route;
              const { state } = webhookState(webhook, now);

              return (
                <tr key={webhook.id}>
                  <td>
                    <Link href={href}>
                      {webhookName(webhook)}
                      <span className="cl-sub cl-mono cl-break">{webhook.url}</span>
                    </Link>
                  </td>
                  <td>
                    <StatusChip state={state}>{webhookStateWord(webhook)}</StatusChip>
                  </td>
                  <td>{eventsSummary(webhook.events)}</td>
                  <td className="cl-nowrap">
                    <RelativeTime value={webhook.created_at} />
                  </td>
                  <td>
                    <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="cl-pager">
        <span>{`${webhooks.length} of ${MAX_WEBHOOKS}`}</span>
      </div>
    </>
  );
}
