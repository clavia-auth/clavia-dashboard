import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Badge, Button, Identifier, Notice, StatusChip } from "@/components/clavia";
import { eventsSummary } from "@/components/webhooks/events";
import { formatDate } from "@/core/connections";
import { failingNotice, webhookName, webhookState } from "@/core/webhooks";
import { signedIn } from "@/server/operator";

import { renderedAt } from "../data";
import { latestDelivery, webhookById } from "./data";
import { WebhookActions } from "./webhook-actions";

type Props = { params: Promise<{ webhookId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { webhookId } = await params;
  const name = webhookName(await webhookById(webhookId));

  return { title: { default: name, template: `%s · ${name}` } };
}

/**
 * A webhook's page: its name, its address, its state and what it hears; the More menu; while its deliveries fail, a
 * notice saying for how long, what the receiver answers and when Clavia switches it off; then the tabs, Activity last.
 * Deliveries and Activity name audit events, so both need `read:audit_events`.
 */
export default async function WebhookLayout({ params, children }: Props) {
  const { operator } = await signedIn();
  if (!operator.can("read:webhooks")) {
    return <Restricted scope="read:webhooks" what="webhooks" />;
  }
  const { webhookId } = await params;
  const webhook = await webhookById(webhookId);
  const audit = operator.can("read:audit_events");
  const failing = webhook.is_enabled && webhook.failing_since !== null;
  const last = failing && audit ? await latestDelivery(webhook.id) : null;
  const now = renderedAt();
  const notice = failingNotice(webhook, last, now, (at) => formatDate(at.toISOString()));
  const state = webhookState(webhook, now);
  const name = webhookName(webhook);
  const base = `/webhooks/${webhook.id}`;
  const update = operator.can("update:webhooks");

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/webhooks">Webhooks</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Webhook</span>
          <h1 className="cl-head-title">{name}</h1>
          <div className="cl-head-meta">
            <Identifier value={webhook.url} name="the URL" />
            <StatusChip state={state.state}>{state.label}</StatusChip>
            <Badge>{eventsSummary(webhook.events)}</Badge>
          </div>
        </div>
        <div className="cl-head-actions">
          <WebhookActions
            webhookId={webhook.id}
            name={name}
            url={webhook.url}
            enabled={webhook.is_enabled}
            can={{ test: update && audit, update, remove: operator.can("delete:webhooks") }}
          />
        </div>
      </div>
      {notice !== null ? (
        <Notice
          tone={notice.tone}
          title={notice.title}
          action={
            audit ? (
              <Button size="sm" href={`${base}/deliveries` as Route}>
                See deliveries
              </Button>
            ) : undefined
          }
        >
          {notice.body}
        </Notice>
      ) : null}
      <PageTabs
        items={[
          { label: "Settings", href: base as Route },
          ...(audit
            ? [
                { label: "Deliveries", href: `${base}/deliveries` as Route },
                { label: "Activity", href: `${base}/activity` as Route },
              ]
            : []),
        ]}
      />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
