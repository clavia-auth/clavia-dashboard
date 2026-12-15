import { Notice } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { secondSecretUntil } from "@/core/webhooks";
import { signedIn } from "@/server/operator";

import { renderedAt } from "../data";
import { webhookById } from "./data";
import { WebhookSettingsForm } from "./settings-form";

/**
 * A webhook's Settings: its address, its description and the events it hears, saved with the card's button. While a
 * rotated secret still signs, a notice says until when.
 */
export default async function WebhookSettingsPage({ params }: { params: Promise<{ webhookId: string }> }) {
  const { operator } = await signedIn();
  const { webhookId } = await params;
  const webhook = await webhookById(webhookId);
  const twoSecrets = secondSecretUntil(webhook, renderedAt());

  return (
    <>
      {twoSecrets !== null ? (
        <Notice title="Two secrets sign every delivery">
          {`The secret was rotated: the previous one signs beside the new one until ${formatDate(twoSecrets.toISOString())}, so the receiver can switch without missing a delivery.`}
        </Notice>
      ) : null}
      <WebhookSettingsForm
        webhook={webhook}
        editable={operator.can("update:webhooks")}
        retarget={operator.can("read:audit_events")}
      />
    </>
  );
}
