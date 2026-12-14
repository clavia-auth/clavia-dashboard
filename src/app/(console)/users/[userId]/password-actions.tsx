"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { requestDialog } from "@/components/app/use-requested-dialog";
import { Button, Field, Modal } from "@/components/clavia";
import { PASSWORD_HELP, PASSWORD_LENGTH } from "@/core/users";
import { fieldError, IDLE } from "@/server/action-state";

import { setPassword } from "../actions";

/**
 * The Password card's two ways to act, in its foot. Sending the link opens the More menu's own confirmation (by
 * `?do=password-link`, as the finder asks for it), so there is one dialog for it on the page; setting a password opens
 * a dialog of its own. Each is passed only when the operator may take it.
 */
export function PasswordActions({
  userId,
  name,
  hasPassword,
  canSendLink,
  canSetPassword,
}: {
  userId: string;
  name: string;
  hasPassword: boolean;
  canSendLink: boolean;
  canSetPassword: boolean;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      {canSendLink ? (
        <Button aria-haspopup="dialog" onClick={() => requestDialog("password-link")}>
          {hasPassword ? "Send a password reset link…" : "Send an invitation…"}
        </Button>
      ) : null}
      {canSetPassword ? (
        <>
          <Button aria-haspopup="dialog" onClick={() => setOpen(true)}>
            {hasPassword ? "Set a new password…" : "Set a password…"}
          </Button>
          <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
            <SetPasswordForm
              titleId={titleId}
              userId={userId}
              name={name}
              hasPassword={hasPassword}
              onBusy={setBusy}
              onClose={() => setOpen(false)}
            />
          </Modal>
        </>
      ) : null}
    </>
  );
}

/**
 * The new password, mounted with each opening, so nothing typed last time is left. It is never shown back, never
 * sent back and never emailed. Neither it nor the dialog is keyed on `hasPassword`, which the save changes: the
 * refreshed page comes back in the same render as the outcome, and the toast must still say it went through.
 */
function SetPasswordForm({
  titleId,
  userId,
  name,
  hasPassword,
  onBusy,
  onClose,
}: {
  titleId: string;
  userId: string;
  name: string;
  hasPassword: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(setPassword.bind(null, userId), IDLE);
  useActionFeedback(state, onClose);
  // Escape does not close the dialog while the password is being set.
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [password, setValue] = useState("");

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          {hasPassword ? `Set a new password for ${name}` : `Set a password for ${name}`}
        </h2>
        <p className="cl-dialog-intro">
          {hasPassword
            ? "Their current password stops working at once; their open sessions stay. Tell them the new one another way: it is not emailed. A reset link, which lets them choose it, is usually better."
            : "It lets them use the sign-in form too. Tell them the password another way: it is not emailed. An invitation, which lets them choose it, is usually better."}
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field label="New password" help={PASSWORD_HELP} error={fieldError(state, "password")}>
          <input
            className="cl-input"
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_LENGTH.min}
            value={password}
            onChange={(event) => setValue(event.target.value)}
            data-autofocus
          />
        </Field>
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Set password
          </Button>
        </div>
      </div>
    </form>
  );
}
