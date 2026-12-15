"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Field, Identifier, Modal, SecretOnceDialog } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { fieldError, IDLE } from "@/server/action-state";

import { type IssuedState, type IssuedToken, issueInitialAccessToken } from "./actions";
import { DEFAULT_EXPIRY, EXPIRIES } from "./expiries";

/**
 * Issue an initial access token for a partner's software to register itself with. Its value is shown once, when Clavia
 * hands it out, with the registration endpoint it is sent to, in a dialog that closes only once the operator says it
 * is stored. `endpoint` is null when Clavia publishes none (registration off) or its discovery could not be read. Its
 * button is the page head's primary one, the only way in: an empty list says what to do rather than offering it again.
 */
export function IssueTokenDialog({ endpoint }: { endpoint: string | null }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<IssuedToken | null>(null);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Issue access token…
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <IssueTokenForm
          titleId={titleId}
          onBusy={setBusy}
          onClose={() => setOpen(false)}
          onIssued={(token) => {
            setOpen(false);
            setIssued(token);
          }}
        />
      </Modal>
      <IssuedTokenDialog issued={issued} endpoint={endpoint} onDone={() => setIssued(null)} />
    </>
  );
}

/** The token just issued, shown once, with how many applications it registers, until when, and where. */
export function IssuedTokenDialog({
  issued,
  endpoint,
  onDone,
}: {
  issued: IssuedToken | null;
  endpoint: string | null;
  onDone: () => void;
}) {
  return (
    <SecretOnceDialog
      open={issued !== null}
      title={`Token issued for ${issued?.description ?? ""}`}
      intro={
        issued === null
          ? undefined
          : `It registers up to ${issued.maxUses === 1 ? "1 application" : `${issued.maxUses} applications`} until ${formatDate(issued.expiresAt)}.`
      }
      facts={
        endpoint !== null ? (
          <dl className="cl-facts cl-facts-stacked">
            <dt>Registration endpoint</dt>
            <dd>
              <Identifier value={endpoint} name="the registration endpoint" />
            </dd>
          </dl>
        ) : null
      }
      secretTitle="Store the token now"
      secret={issued?.token ?? ""}
      onDone={onDone}
    >
      Send it to the partner over a channel you trust: their software sends it as a bearer token when it registers.
      Clavia keeps only a hash: if it is lost, revoke it and issue another.
    </SecretOnceDialog>
  );
}

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
function IssueTokenForm({
  titleId,
  onBusy,
  onClose,
  onIssued,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onIssued: (issued: IssuedToken) => void;
}) {
  const [state, action, pending] = useActionState<IssuedState, FormData>(issueInitialAccessToken, IDLE);
  // The token's own dialog says it was issued: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    if (state.status === "success" && state.issued !== undefined) onIssued(state.issued);
  }, [state, onIssued]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [description, setDescription] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiresIn, setExpiresIn] = useState(String(DEFAULT_EXPIRY));

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Issue a registration access token
        </h2>
        <p className="cl-dialog-intro">Give it to the partner whose software will register itself. You see it once.</p>
      </div>
      <div className="cl-dialog-body">
        <Field
          label="Description"
          help="Who it is for. Shown in this list and in the audit log; the token itself is never shown again."
          error={fieldError(state, "description")}
        >
          <input
            className="cl-input"
            name="description"
            placeholder="Partner portal — Q1"
            required
            maxLength={120}
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            data-autofocus
          />
        </Field>
        <div className="cl-row">
          <Field
            label="Registrations allowed"
            help="How many applications it may register, 1 to 1000."
            error={fieldError(state, "max_uses")}
          >
            <input
              className="cl-input"
              name="max_uses"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              required
              value={maxUses}
              onChange={(event) => setMaxUses(event.target.value)}
            />
          </Field>
          <Field
            label="Expires after"
            help="It stops working then, used or not."
            error={fieldError(state, "expires_in")}
          >
            <select
              className="cl-select"
              name="expires_in"
              value={expiresIn}
              onChange={(event) => setExpiresIn(event.target.value)}
            >
              {EXPIRIES.map((expiry) => (
                <option key={expiry.seconds} value={String(expiry.seconds)}>
                  {expiry.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Issue token
          </Button>
        </div>
      </div>
    </form>
  );
}
