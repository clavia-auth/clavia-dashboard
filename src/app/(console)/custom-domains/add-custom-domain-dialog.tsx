"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Field, Modal } from "@/components/clavia";
import { fieldError, IDLE } from "@/server/action-state";

import { addCustomDomain } from "./actions";

/**
 * Add a custom domain: its host name alone. Clavia keeps it pending and names the records to publish, which the
 * domain's page, where the dialog leads, shows.
 */
export function AddCustomDomainDialog() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Add custom domain
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <AddCustomDomainForm titleId={titleId} onBusy={setBusy} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
function AddCustomDomainForm({
  titleId,
  onBusy,
  onClose,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(addCustomDomain, IDLE);
  // A success leads to the domain's page: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [domain, setDomain] = useState("");

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Add a custom domain
        </h2>
        <p className="cl-dialog-intro">
          The sign-in pages will be served on it once you publish the records Clavia names and verify it.
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field
          label="Domain"
          help="A host name you control, outside this server's own domain. It cannot change: delete it and add another."
          error={fieldError(state, "domain")}
        >
          <input
            className="cl-input cl-input-mono"
            name="domain"
            placeholder="login.acme.example"
            required
            maxLength={253}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            data-autofocus
          />
        </Field>
      </div>
      <div className="cl-dialog-foot">
        <span>Nothing is served on it until it is verified.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Add custom domain
          </Button>
        </div>
      </div>
    </form>
  );
}
