"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useDerivedField } from "@/components/app/use-derived-field";
import { Button, Field, Modal } from "@/components/clavia";
import { slugify } from "@/core/slug";
import { fieldError, IDLE } from "@/server/action-state";

import { createOrganization } from "./actions";

/**
 * Create an organization: its display name, then its name, made from the display name and changeable. Its page, where
 * the dialog leads, is where members are added.
 */
export function CreateOrganizationDialog() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Create organization
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateOrganizationForm titleId={titleId} onBusy={setBusy} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** An organization's name is at most this long (the contract's `OrganizationName`). */
const NAME_LENGTH = 50;

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
function CreateOrganizationForm({
  titleId,
  onBusy,
  onClose,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(createOrganization, IDLE);
  // A success leads to the organization's page: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [displayName, setDisplayName] = useState("");
  // The name is made from the display name as it is typed, until the operator writes their own.
  const name = useDerivedField(displayName, (typed) => slugify(typed, NAME_LENGTH));

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Create an organization
        </h2>
        <p className="cl-dialog-intro">A company your applications serve. You add its members on its page.</p>
      </div>
      <div className="cl-dialog-body">
        <Field
          label="Display name"
          optional
          help="What sign-in pages and tokens show. Its name, without one."
          error={fieldError(state, "display_name")}
        >
          <input
            className="cl-input"
            name="display_name"
            placeholder="Initech"
            maxLength={255}
            autoComplete="off"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field
          label="Name"
          help="Made from the display name; change it if you like. What a request names it by: 1 to 50 of a to z, 0 to 9, hyphens and underscores, unique among your organizations."
          error={fieldError(state, "name")}
        >
          <input
            className="cl-input cl-input-mono"
            name="name"
            placeholder="initech"
            required
            maxLength={NAME_LENGTH}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={name.value}
            onChange={(event) => name.onChange(event.target.value)}
          />
        </Field>
      </div>
      <div className="cl-dialog-foot">
        <span>Nobody belongs to it yet.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Create organization
          </Button>
        </div>
      </div>
    </form>
  );
}
