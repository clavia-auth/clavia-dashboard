"use client";

import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, type ButtonVariant, Field, Identifier, Modal, SecretOnceDialog, Switch } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import { fieldError, IDLE } from "@/server/action-state";

import { issueProvisioningToken, type ProvisioningIssuedState } from "../../actions";
import { DEFAULT_PROVISIONING_EXPIRY, PROVISIONING_EXPIRIES } from "./expiries";

type Issued = NonNullable<ProvisioningIssuedState["issued"]>;

/**
 * Issue the token a directory provisions this sign-in method with. Its value and the base URL to give the directory
 * are shown once, when Clavia hands them out, in a dialog that closes only once the operator says they are stored.
 * `enterprise` is an OpenID Connect or SAML method, where the directory's person is matched to a sign-in by an
 * attribute.
 */
export function IssueTokenDialog({
  connection,
  enterprise,
  label = "Issue token…",
  variant = "secondary",
}: {
  connection: string;
  enterprise: boolean;
  label?: string;
  variant?: ButtonVariant;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const titleId = useId();

  return (
    <>
      <Button variant={variant} size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <IssueTokenForm
          titleId={titleId}
          connection={connection}
          enterprise={enterprise}
          onBusy={setBusy}
          onClose={() => setOpen(false)}
          onIssued={(token) => {
            setOpen(false);
            setIssued(token);
          }}
        />
      </Modal>
      <IssuedTokenDialog issued={issued} onDone={() => setIssued(null)} />
    </>
  );
}

/** The token just issued, shown once, with the base URL the directory sends it to and when it stops working. */
export function IssuedTokenDialog({ issued, onDone }: { issued: Issued | null; onDone: () => void }) {
  return (
    <SecretOnceDialog
      open={issued !== null}
      title={`Token issued for ${issued?.description ?? ""}`}
      intro="The directory needs the token and the base URL. This is the only time the token is shown."
      facts={
        issued !== null ? (
          <dl className="cl-facts cl-facts-stacked">
            <dt>Base URL</dt>
            <dd>
              <Identifier value={issued.baseUrl} />
            </dd>
            <dt>Expires</dt>
            <dd>{formatDate(issued.expiresAt)}</dd>
          </dl>
        ) : null
      }
      secretTitle="Store the token and the base URL now"
      secret={issued?.token ?? ""}
      onDone={onDone}
    >
      Paste both into the directory&apos;s provisioning settings. Clavia keeps only a hash: if the token is lost, revoke
      it and issue another.
    </SecretOnceDialog>
  );
}

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
function IssueTokenForm({
  titleId,
  connection,
  enterprise,
  onBusy,
  onClose,
  onIssued,
}: {
  titleId: string;
  connection: string;
  enterprise: boolean;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onIssued: (issued: Issued) => void;
}) {
  const [state, action, pending] = useActionState<ProvisioningIssuedState, FormData>(
    issueProvisioningToken.bind(null, connection, enterprise),
    IDLE,
  );
  // The token's own dialog says it was issued: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    if (state.status === "success" && state.issued !== undefined) onIssued(state.issued);
  }, [state, onIssued]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [description, setDescription] = useState("");
  const [expiresIn, setExpiresIn] = useState(String(DEFAULT_PROVISIONING_EXPIRY));
  const [subject, setSubject] = useState("externalId");
  const [trusted, setTrusted] = useState(false);
  const [deactivates, setDeactivates] = useState(false);

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Issue a provisioning token
        </h2>
        <p className="cl-dialog-intro">
          Give it, with the base URL shown next, to the directory that manages this sign-in method&apos;s accounts.
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field
          label="Description"
          help="Which directory it is for. The token is never shown again, so this is how you tell it apart."
          error={fieldError(state, "description")}
        >
          <input
            className="cl-input"
            name="description"
            placeholder="Entra ID, production tenant"
            required
            maxLength={120}
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field
          label="Expires after"
          help="Provisioning stops then. The Provisioning tab warns thirty days before, so you can issue the next one."
          error={fieldError(state, "expires_in")}
        >
          <select
            className="cl-select cl-narrow"
            name="expires_in"
            value={expiresIn}
            onChange={(event) => setExpiresIn(event.target.value)}
          >
            {PROVISIONING_EXPIRIES.map((expiry) => (
              <option key={expiry.seconds} value={String(expiry.seconds)}>
                {expiry.label}
              </option>
            ))}
          </select>
        </Field>
        {enterprise ? (
          <Field
            label="Person's identifier"
            help="The SCIM attribute that names a person at sign-in: their first sign-in is found by it. Entra ID sends externalId, mapped from the object ID its SAML claim carries; Okta sends its login as userName."
            error={fieldError(state, "subject_attribute")}
          >
            <select
              className="cl-select cl-narrow"
              name="subject_attribute"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
            >
              <option value="externalId">externalId (Entra ID)</option>
              <option value="userName">userName (Okta)</option>
            </select>
          </Field>
        ) : null}
        <Switch
          label="Trust the addresses it sends"
          help="Off, the directory cannot vouch for an address, so it cannot reach an existing account through one. Switch it on only for a directory that owns its domain."
          name="addresses_trusted"
          checked={trusted}
          onChange={setTrusted}
        />
        <Switch
          label="Deleting deactivates"
          help="A delete from the directory deactivates the account instead of removing it, for those who must keep accounts."
          name="delete_deactivates"
          checked={deactivates}
          onChange={setDeactivates}
        />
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
