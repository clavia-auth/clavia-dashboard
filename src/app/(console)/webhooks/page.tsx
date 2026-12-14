import type { Metadata } from "next";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { CreateWebhookDialog } from "./create-webhook-dialog";
import { renderedAt } from "./data";
import { WebhooksList } from "./webhooks-list";

export const metadata: Metadata = { title: "Webhooks" };

/**
 * Every webhook: the addresses Clavia posts the audit events they subscribe to, twenty at most, all in one list.
 * Adding one needs `read:audit_events` beside `create:webhooks`: streaming the log is reading it.
 */
export default async function WebhooksPage() {
  const { operator } = await signedIn();
  if (!operator.can("read:webhooks")) {
    return <Restricted scope="read:webhooks" what="webhooks" />;
  }
  const canCreate = operator.can("create:webhooks") && operator.can("read:audit_events");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Webhooks</h1>
          <p className="cl-head-desc">
            Addresses that receive the audit events they subscribe to, signed as Standard Webhooks. Twenty at most.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <CreateWebhookDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <Suspense fallback={<TableSkeleton columns={5} rows={3} />}>
          <WebhooksTable canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function WebhooksTable({ canCreate }: { canCreate: boolean }) {
  const { api } = await signedIn();
  const webhooks = await load(api.webhooks.list());

  return <WebhooksList webhooks={webhooks} canCreate={canCreate} now={renderedAt()} />;
}
