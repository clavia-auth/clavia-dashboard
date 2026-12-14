"use client";

import { useState, useTransition } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";
import { type ActionState, IDLE } from "@/server/action-state";

import { deleteWebhook, type IssuedSecret, rotateWebhookSecret, setWebhookEnabled, testWebhook } from "../actions";
import { WebhookSecretDialog } from "../webhook-secret-dialog";
import { deleteDialog, rotateDialog, switchOffDialog, switchOnDialog, type WebhookAction, webhookMenu } from "./words";

type Dialog = Exclude<WebhookAction, "test">;

/**
 * What can be done to a webhook as a whole, in its More menu: send a test event (at once: it only queues one delivery),
 * rotate the signing secret (then the new one, once), and, below the line, switch it off and delete it. Switching back
 * on is offered while it is off. Each item shows only with the scopes Clavia asks for; a test of a webhook switched off
 * is refused by Clavia, so the item says why instead.
 */
export function WebhookActions({
  webhookId,
  name,
  url,
  enabled,
  can,
}: {
  webhookId: string;
  name: string;
  url: string;
  enabled: boolean;
  can: Readonly<{ test: boolean; update: boolean; remove: boolean }>;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [issued, setIssued] = useState<IssuedSecret | null>(null);
  const [tested, setTested] = useState<ActionState>(IDLE);
  const [, startTesting] = useTransition();
  useActionFeedback(tested);
  const opened = (which: Dialog) => ({ open: dialog === which, onClose: () => setDialog(null) });
  const subject = { name, url };

  const items: MoreMenuItem[] = webhookMenu(can, enabled).map(({ action, ...item }) => ({
    ...item,
    onSelect:
      action === "test"
        ? () => startTesting(async () => setTested(await testWebhook(webhookId)))
        : () => setDialog(action),
  }));

  return (
    <>
      <MoreMenu items={items} />
      <ConsequenceAction
        {...opened("rotate")}
        {...rotateDialog(subject)}
        action={async () => {
          const state = await rotateWebhookSecret(webhookId);
          if (state.issued !== undefined) setIssued(state.issued);

          return state;
        }}
      />
      <ConsequenceAction
        {...opened("switch-on")}
        {...switchOnDialog(subject)}
        action={setWebhookEnabled.bind(null, webhookId, true)}
      />
      <ConsequenceAction
        {...opened("switch-off")}
        {...switchOffDialog(subject)}
        action={setWebhookEnabled.bind(null, webhookId, false)}
      />
      <ConsequenceAction
        {...opened("delete")}
        {...deleteDialog(subject)}
        action={deleteWebhook.bind(null, webhookId)}
      />
      <WebhookSecretDialog issued={issued} onDone={() => setIssued(null)} />
    </>
  );
}
