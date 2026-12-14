"use client";

import { Identifier, SecretOnceDialog } from "@/components/clavia";

import type { IssuedSecret } from "./actions";

/**
 * A webhook's signing secret, shown once: when the webhook is added, and when its secret is rotated (then the previous
 * one signs beside it for 24 hours, which the dialog says). The receiver verifies each delivery's
 * `webhook-signature` with it (Standard Webhooks).
 */
export function WebhookSecretDialog({
  issued,
  added = false,
  onDone,
}: {
  issued: IssuedSecret | null;
  added?: boolean;
  onDone: () => void;
}) {
  return (
    <SecretOnceDialog
      open={issued !== null}
      title={added ? `${issued?.name ?? "Webhook"} added` : `New signing secret for ${issued?.name ?? "the webhook"}`}
      intro={
        added
          ? "Clavia signs every delivery with this secret, as Standard Webhooks do. Give it to the receiver, which checks each delivery's webhook-signature header."
          : "For the next 24 hours every delivery is signed with this secret and the previous one, so the receiver can switch without missing any. After that, only this one signs."
      }
      facts={
        issued !== null ? (
          <dl className="cl-facts">
            <dt>URL</dt>
            <dd>
              <Identifier value={issued.url} name="the URL" />
            </dd>
          </dl>
        ) : null
      }
      secretTitle="Copy the signing secret now"
      secret={issued?.secret ?? ""}
      onDone={onDone}
    >
      Clavia keeps it sealed and never shows it again. If it is lost, rotate it.
    </SecretOnceDialog>
  );
}
