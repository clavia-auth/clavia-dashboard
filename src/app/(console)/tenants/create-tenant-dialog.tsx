"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useDerivedField } from "@/components/app/use-derived-field";
import { Button, Field, Modal } from "@/components/clavia";
import { slugify } from "@/core/slug";
import { fieldError, IDLE } from "@/server/action-state";

import { type CreatedTenantSecret, createTenant, type CreateTenantState } from "./actions";
import { TenantSecretDialog } from "./tenant-secret-dialog";

/**
 * Create a tenant: its name, then its slug, made from the name and changeable until the tenant exists (it makes the
 * issuer and hosts, and never changes after), and optionally its first administrator. Its bootstrap client's secret
 * is shown once, in a dialog that closes only once the operator says it is stored.
 */
export function CreateTenantDialog() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreatedTenantSecret | null>(null);
  const titleId = useId();

  return (
    <>
      <Button variant="primary" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus size={15} aria-hidden="true" />
        Create tenant
      </Button>
      <Modal open={open} onDismiss={busy ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <CreateTenantForm
          titleId={titleId}
          onBusy={setBusy}
          onClose={() => setOpen(false)}
          onCreated={(secret) => {
            setOpen(false);
            setCreated(secret);
          }}
        />
      </Modal>
      <TenantSecretDialog created={created} onDone={() => setCreated(null)} />
    </>
  );
}

/** A tenant's slug is at most this long: it is a DNS label of its hosts. */
const SLUG_LENGTH = 40;

/** The dialog's form, mounted with each opening, so a form left half filled starts afresh. */
function CreateTenantForm({
  titleId,
  onBusy,
  onClose,
  onCreated,
}: {
  titleId: string;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
  onCreated: (created: CreatedTenantSecret) => void;
}) {
  const [state, action, pending] = useActionState<CreateTenantState, FormData>(createTenant, IDLE);
  // The secret's own dialog says it was created: only a refusal is toasted.
  useActionFeedback(state.status === "error" ? state : IDLE);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    if (state.status === "success" && state.created !== undefined) onCreated(state.created);
  }, [state, onCreated]);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [name, setName] = useState("");
  // The slug is made from the name as it is typed, until the operator writes their own.
  const slug = useDerivedField(name, (typed) => slugify(typed, SLUG_LENGTH));
  const [administrator, setAdministrator] = useState("");
  const label = slug.value.trim().toLowerCase() || "{slug}";

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Create a tenant
        </h2>
        <p className="cl-dialog-intro">
          An identity provider of its own, ready at once: its accounts, keys and Management API, and a machine client to
          administer it, whose secret you see once.
        </p>
      </div>
      <div className="cl-dialog-body">
        <Field label="Name" help="What operators call it. It can change." error={fieldError(state, "name")}>
          <input
            className="cl-input"
            name="name"
            placeholder="Acme Reports"
            required
            maxLength={100}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
            data-autofocus
          />
        </Field>
        <Field
          label="Slug"
          help={`Made from the name; change it if you like. 3 to 40 of a to z, 0 to 9 and hyphens. It names the tenant's hosts, auth.${label}… and management.${label}…, and never changes.`}
          error={fieldError(state, "slug")}
        >
          <input
            className="cl-input cl-input-mono"
            name="slug"
            placeholder="acme-reports"
            required
            minLength={3}
            maxLength={SLUG_LENGTH}
            pattern="[a-zA-Z0-9\-]+"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={slug.value}
            onChange={(event) => slug.onChange(event.target.value)}
          />
        </Field>
        <Field
          label="Administrator's email"
          optional
          help="Clavia makes them an account in the new tenant, holding every permission of its Management API, and mails them an invitation to choose a password."
          error={fieldError(state, "administrator")}
        >
          <input
            className="cl-input"
            name="administrator"
            type="email"
            placeholder="ada@acme.example"
            maxLength={320}
            autoComplete="off"
            value={administrator}
            onChange={(event) => setAdministrator(event.target.value)}
          />
        </Field>
      </div>
      <div className="cl-dialog-foot">
        <span>Its hosts need DNS records and certificates before anybody can reach them.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Create tenant
          </Button>
        </div>
      </div>
    </form>
  );
}
