import type { Metadata } from "next";
import { Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card } from "@/components/clavia";
import { webhookHost } from "@/core/webhooks";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { webhookById } from "../data";
import { DeliveriesList } from "./deliveries-list";

export const metadata: Metadata = { title: "Deliveries" };

const PER_PAGE = 25;

/**
 * What was sent to the webhook, newest first, a page at a time: each audit event's delivery through its attempts,
 * what the receiver answered last and when the next attempt is. Clavia keeps an ended delivery seven days, and never
 * a body. The log names the events sent, so it needs `read:audit_events`.
 */
export default async function WebhookDeliveriesPage({
  params,
  searchParams,
}: {
  params: Promise<{ webhookId: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="deliveries, which name the audit events sent" />;
  }
  const { webhookId } = await params;
  const { page } = await searchParams;
  const webhook = await webhookById(webhookId);

  return (
    <Card
      title="Deliveries"
      description={`What was sent to ${webhookHost(webhook.url)}, newest first. Kept seven days after the last attempt. Bodies are never stored.`}
      flush
    >
      <Suspense key={page ?? ""} fallback={<TableSkeleton columns={5} rows={5} />}>
        <DeliveriesTable webhookId={webhookId} page={pageFrom(page)} />
      </Suspense>
    </Card>
  );
}

async function DeliveriesTable({ webhookId, page }: { webhookId: string; page: number }) {
  const { api } = await signedIn();
  const deliveries = await load(api.webhooks.deliveries(webhookId, { page, perPage: PER_PAGE }));

  return <DeliveriesList webhookId={webhookId} deliveries={deliveries} />;
}
