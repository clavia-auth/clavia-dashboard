"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, type ButtonVariant, Field, Modal } from "@/components/clavia";
import { fieldError, IDLE } from "@/server/action-state";

import { createRole } from "./actions";

/**
 * A new role: its name and what it is for. Its permissions are chosen next, on its Permissions tab, where creating
 * it leads; until then it grants nothing. The head's button is the page's primary one; an empty list's, `secondary`.
 */
export function CreateRoleDialog({ variant = "primary" }: { variant?: ButtonVariant }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Button variant={variant} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Create role
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateRoleForm titleId={titleId} onBusy={setBusy} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The form, mounted with each opening, so what was typed last time is gone. */
function CreateRoleForm({
  titleId,
  onBusy,
  onCancel,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
}) {
  const [state, action, pending] = useActionState(createRole, IDLE);
  useActionFeedback(state);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: a form action resets its uncontrolled fields.
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Create a role
        </h2>
        <p className="cl-dialog-intro">
          A set of permissions, possibly across APIs, that you give to people. It grants nothing until you choose its
          permissions, next.
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field label="Name" help="What operators and the audit log call it." error={fieldError(state, "name")}>
          <input
            className="cl-input"
            name="name"
            autoComplete="off"
            placeholder="Support agent"
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field label="Description" optional error={fieldError(state, "description")}>
          <input
            className="cl-input"
            name="description"
            autoComplete="off"
            placeholder="Reads accounts to help their owners"
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
            Create and choose permissions
          </Button>
        </div>
      </div>
    </form>
  );
}
