"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { ACCESS_TOKEN_FORMAT_OPTIONS } from "@/components/app/access-token-format";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, type ButtonVariant, Field, Modal, Switch } from "@/components/clavia";
import type { AccessTokenFormat } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { createApi } from "./actions";

/**
 * A new API: its name, its audience (never changed afterwards), whether it enforces roles and its token format. Its
 * permissions are defined next, on its Permissions tab, where creating it leads. The head's button is the page's
 * primary one; an empty list's, `secondary`.
 */
export function CreateApiDialog({ variant = "primary" }: { variant?: ButtonVariant }) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <Button variant={variant} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Create API
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateApiForm titleId={titleId} onBusy={setBusy} onCancel={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The form, mounted with each opening, so what was typed last time is gone. */
function CreateApiForm({
  titleId,
  onBusy,
  onCancel,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
}) {
  const formatId = useId();
  const [state, action, pending] = useActionState(createApi, IDLE);
  useActionFeedback(state);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: a form action resets its uncontrolled fields.
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [enforce, setEnforce] = useState(true);
  const [format, setFormat] = useState<AccessTokenFormat>("opaque");
  const formatError = fieldError(state, "access_token_format");

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Create an API
        </h2>
        <p className="cl-dialog-intro">Register what your service is, then define its permissions.</p>
      </div>
      <div className="cl-dialog-body">
        <Field label="Name" error={fieldError(state, "name")}>
          <input
            className="cl-input"
            name="name"
            autoComplete="off"
            placeholder="Reports API"
            required
            maxLength={200}
            value={name}
            onChange={(event) => setName(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field
          label="Audience"
          help="An absolute URI that tokens will name. It can never change."
          error={fieldError(state, "identifier")}
        >
          <input
            className="cl-input cl-input-mono"
            name="identifier"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://api.example.com/reports"
            required
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
          />
        </Field>
        <Switch
          name="enforce_policies"
          label="Enforce roles"
          help="Recommended. A person's token carries only what their roles grant."
          checked={enforce}
          onChange={setEnforce}
        />
        <fieldset className="cl-options" aria-describedby={formatError ? `${formatId}-error` : undefined}>
          <legend className="cl-field-label">Token format</legend>
          {ACCESS_TOKEN_FORMAT_OPTIONS.map((option) => (
            <label key={option.value} className="cl-option">
              <input
                type="radio"
                name="access_token_format"
                value={option.value}
                checked={format === option.value}
                aria-describedby={`${formatId}-${option.value}`}
                onChange={() => setFormat(option.value)}
              />
              <span className="cl-toggle-text">
                <span className="cl-field-label">{option.label}</span>
                <span id={`${formatId}-${option.value}`} className="cl-field-help">
                  {option.description}
                </span>
              </span>
            </label>
          ))}
          {formatError ? (
            <span id={`${formatId}-error`} className="cl-field-error">
              {formatError}
            </span>
          ) : null}
        </fieldset>
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
            Create and add permissions
          </Button>
        </div>
      </div>
    </form>
  );
}
