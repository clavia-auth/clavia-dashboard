"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Field, Modal } from "@/components/clavia";
import { EventPicker } from "@/components/webhooks/event-picker";
import { fieldError, IDLE } from "@/server/action-state";

import { createWebhook, type IssuedSecret, type SecretState } from "./actions";
import { WebhookSecretDialog } from "./webhook-secret-dialog";

/**
 * Add a webhook: where Clavia posts, what it is, which events it hears. Clavia generates its signing secret and hands
 * it out once, in a dialog that closes only once the operator says it is stored.
 */
export function CreateWebhookDialog() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedSecret | null>(null);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Add webhook
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateWebhookForm
          titleId={titleId}
          onBusy={setBusy}
          onClose={() => setOpen(false)}
          onCreated={(secret) => {
            setOpen(false);
            setIssued(secret);
          }}
        />
      </Modal>
      <WebhookSecretDialog issued={issued} added onDone={() => setIssued(null)} />
    </>
  );
}

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
export function CreateWebhookForm({
  titleId,
  onBusy,
  onClose,
  onCreated,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onCreated: (issued: IssuedSecret) => void;
}) {
  const [state, action, pending] = useActionState<SecretState, FormData>(createWebhook, IDLE);
  // The secret's own dialog says it was added: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    if (state.status === "success" && state.issued !== undefined) onCreated(state.issued);
  }, [state, onCreated]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [url, setUrl] = useState("");
  const [description, setDescription] = useState("");

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Add a webhook
        </h2>
        <p className="cl-dialog-intro">Clavia posts each event it subscribes to, signed with a secret you see once.</p>
      </div>
      <div className="cl-dialog-body">
        <Field
          label="URL"
          help="https only. It is checked now and before every delivery: an address on a private network is refused."
          error={fieldError(state, "url")}
        >
          <input
            className="cl-input cl-input-mono"
            name="url"
            type="url"
            inputMode="url"
            placeholder="https://siem.acme.example/ingest"
            required
            maxLength={2048}
            autoComplete="off"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field
          label="Description"
          optional
          help="What receives it, so you can tell webhooks apart."
          error={fieldError(state, "description")}
        >
          <input
            className="cl-input"
            name="description"
            maxLength={120}
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <EventPicker error={fieldError(state, "events")} />
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Add webhook
          </Button>
        </div>
      </div>
    </form>
  );
}
