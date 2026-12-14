"use client";

import { Plus } from "lucide-react";
import type { Route } from "next";
import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Field, Modal, Notice, Switch } from "@/components/clavia";
import { IDLE } from "@/server/action-state";

import { createUser, type CreateUserState } from "./actions";
import { PASSWORD_HELP, PASSWORD_LENGTH } from "@/core/users";

type Pool = Readonly<{ name: string; displayName: string }>;
type PasswordChoice = "invite" | "set";

/**
 * A new account in one of the password pools. By default it is invited to choose its password from a link Clavia
 * mails (which needs `create:user_tickets`); otherwise the operator sets one now and tells them another way. The
 * operator lands on the account once it is made.
 */
export function CreateUserDialog({ pools, canInvite }: { pools: readonly Pool[]; canInvite: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Create user
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateUserForm
          titleId={titleId}
          pools={pools}
          canInvite={canInvite}
          onBusy={setBusy}
          onClose={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}

/** The dialog's content, mounted with each opening, so a form left half filled or a result shown starts afresh. */
function CreateUserForm({
  titleId,
  pools,
  canInvite,
  onBusy,
  onClose,
}: {
  titleId: string;
  pools: readonly Pool[];
  canInvite: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<CreateUserState, FormData>(createUser, IDLE);
  useActionFeedback(state.status === "uninvited" ? IDLE : state);
  // Escape does not close the dialog while the account is being made.
  useEffect(() => onBusy(pending), [pending, onBusy]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [connection, setConnection] = useState(defaultPool(pools));
  const [choice, setChoice] = useState<PasswordChoice>(canInvite ? "invite" : "set");
  const [password, setPassword] = useState("");
  const [verified, setVerified] = useState(false);
  const errors = state.status === "error" ? state.fields : {};

  if (state.status === "uninvited") {
    return (
      <div className="cl-dialog">
        <div className="cl-dialog-head">
          <h2 id={titleId} className="cl-dialog-title">
            User created, invitation not sent
          </h2>
        </div>
        <div className="cl-dialog-body">
          <Notice tone="attention" title="No link is on its way">
            {state.message}
          </Notice>
        </div>
        <div className="cl-dialog-foot">
          <span>Recorded in the audit log under your name.</span>
          <div className="cl-dialog-actions">
            <Button onClick={onClose}>Close</Button>
            <Button variant="primary" href={`/users/${state.userId}` as Route} autoFocus>
              Open the user
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Create a user
        </h2>
        <p className="cl-dialog-intro">
          They sign in with this address. Invite them to choose a password, or set one now.
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field label="Email" error={errors.email}>
          <input
            className="cl-input"
            type="email"
            name="email"
            autoComplete="off"
            placeholder="name@example.com"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            data-autofocus
          />
        </Field>
        {pools.length > 1 ? (
          <Field label="Sign-in method" help="Only password pools take accounts made here." error={errors.connection}>
            <select
              className="cl-select"
              name="connection"
              value={connection}
              onChange={(event) => setConnection(event.target.value)}
            >
              {pools.map((pool) => (
                <option key={pool.name} value={pool.name}>
                  {pool.displayName} ({pool.name})
                </option>
              ))}
            </select>
          </Field>
        ) : pools.length === 1 ? (
          <input type="hidden" name="connection" value={connection} />
        ) : null}
        <Field label="Name" optional error={errors.name}>
          <input
            className="cl-input"
            type="text"
            name="name"
            autoComplete="off"
            maxLength={255}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <fieldset className="cl-options">
          <legend className="cl-sr-only">How they get a password</legend>
          <Option
            value="invite"
            checked={choice === "invite"}
            onSelect={setChoice}
            disabled={!canInvite}
            label="Send an invitation"
            help={
              canInvite ? (
                "They choose their password from a link Clavia emails. Recommended."
              ) : (
                <>
                  Your roles do not grant <code className="cl-word">create:user_tickets</code>, which sending it needs.
                </>
              )
            }
          />
          <Option
            value="set"
            checked={choice === "set"}
            onSelect={setChoice}
            label="Set a password now"
            help="Tell them the password another way: it is not emailed."
          />
        </fieldset>
        {choice === "set" ? (
          <Field label="Password" help={PASSWORD_HELP} error={errors.password}>
            <input
              className="cl-input"
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_LENGTH.min}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
        ) : null}
        <Switch
          label="Address confirmed"
          help="Only if you know the address is theirs."
          name="email_verified"
          checked={verified}
          onChange={setVerified}
        />
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Create user
          </Button>
        </div>
      </div>
    </form>
  );
}

/** One way to give the account its password: a radio and what it means, the whole card its label. */
function Option({
  value,
  checked,
  disabled,
  label,
  help,
  onSelect,
}: {
  value: PasswordChoice;
  checked: boolean;
  disabled?: boolean;
  label: string;
  help: React.ReactNode;
  onSelect: (value: PasswordChoice) => void;
}) {
  const id = useId();

  return (
    <label className="cl-option">
      <input
        type="radio"
        name="password_choice"
        value={value}
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-help`}
        onChange={() => onSelect(value)}
      />
      <span className="cl-toggle-text">
        <span className="cl-field-label">{label}</span>
        <span id={`${id}-help`} className="cl-field-help">
          {help}
        </span>
      </span>
    </label>
  );
}

/** The pool picked first: Clavia's default one, `password`, when it is among them. */
function defaultPool(pools: readonly Pool[]): string {
  return (pools.find((pool) => pool.name === "password") ?? pools[0])?.name ?? "";
}
