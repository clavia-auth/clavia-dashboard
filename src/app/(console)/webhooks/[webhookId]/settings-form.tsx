"use client";

import { useActionState, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Button, Card, Field, Notice } from "@/components/clavia";
import { EventPicker } from "@/components/webhooks/event-picker";
import type { Webhook } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { updateWebhook } from "../actions";

/**
 * Where a webhook posts, what it is, and what it hears, saved with the card's button. `editable` is whether the
 * operator may change it at all (`update:webhooks`); `retarget` whether they may change the address and the events,
 * which Clavia also asks `read:audit_events` for: streaming the log is reading it. The fields start again from
 * Clavia's copy whenever it changes.
 */
export function WebhookSettingsForm({
  webhook,
  editable,
  retarget,
}: {
  webhook: Webhook;
  editable: boolean;
  retarget: boolean;
}) {
  const [state, action, pending] = useActionState(updateWebhook.bind(null, webhook.id, editable && retarget), IDLE);
  useActionFeedback(state);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [url, setUrl] = useState(webhook.url);
  const [description, setDescription] = useState(webhook.description);
  useStartOver(webhook.updated_at, () => {
    setUrl(webhook.url);
    setDescription(webhook.description);
  });

  return (
    <form action={action}>
      <Card
        title="Settings"
        description="Changing the address or the events needs read:audit_events as well: streaming the log is reading it."
        footer={
          editable ? (
            <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
              Save settings
            </Button>
          ) : undefined
        }
      >
        <div className="cl-form">
          {!editable ? (
            <Notice title="Read only">
              Your roles do not grant <code className="cl-word">update:webhooks</code>, so you can see this webhook but
              not change it.
            </Notice>
          ) : !retarget ? (
            <Notice title="The address and the events are read only">
              Your roles do not grant <code className="cl-word">read:audit_events</code>, which Clavia asks for before
              they change. The description is yours to edit.
            </Notice>
          ) : null}
          <fieldset className="cl-fieldset" disabled={!editable || pending}>
            <div className="cl-form">
              <Field
                label="URL"
                help="https only. An address on a private network is refused, now and before every delivery."
                error={fieldError(state, "url")}
              >
                <input
                  className="cl-input cl-input-mono"
                  name="url"
                  type="url"
                  inputMode="url"
                  required
                  maxLength={2048}
                  autoComplete="off"
                  disabled={!retarget}
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </Field>
              <Field label="Description" optional error={fieldError(state, "description")}>
                <input
                  className="cl-input"
                  name="description"
                  maxLength={120}
                  autoComplete="off"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </Field>
              <EventPicker
                defaultValue={webhook.events}
                version={webhook.updated_at}
                disabled={!retarget}
                error={fieldError(state, "events")}
              />
            </div>
          </fieldset>
        </div>
      </Card>
    </form>
  );
}
