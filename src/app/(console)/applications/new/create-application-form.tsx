"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Switch } from "@/components/clavia";
import { IDLE } from "@/server/action-state";

import { createApplication, type CredentialsState } from "../actions";
import { ClientSecretDialog } from "../client-secret-dialog";
import { KIND_NAMES, KINDS, type Kind } from "../kinds";

/**
 * The kind first, as radio cards each saying what it is in one sentence, then the details that kind needs. A
 * confidential application's secret comes back once: it is shown over the page, and closing it opens the application.
 * A public one has none, and opens at once.
 */
export function CreateApplicationForm() {
  const router = useRouter();
  const [state, action, pending] = useActionState<CredentialsState, FormData>(createApplication, IDLE);
  // A created application's secret is in the dialog, not in a toast: the toast says it is created.
  useActionFeedback(state);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [kind, setKind] = useState<Kind>("web");
  const [name, setName] = useState("");
  const [redirectUris, setRedirectUris] = useState("");
  const [firstParty, setFirstParty] = useState(true);
  const errors = state.status === "error" ? state.fields : {};
  const credentials = state.credentials;

  return (
    <>
      <form action={action} className="flex flex-col gap-6">
        <Card title="Kind" description="How it runs decides how it proves who it is and what it may ask for.">
          <fieldset className="cl-options" disabled={pending}>
            <legend className="cl-sr-only">Kind</legend>
            {KIND_NAMES.map((value) => (
              <KindOption key={value} kind={value} checked={kind === value} onSelect={setKind} />
            ))}
          </fieldset>
          {errors.kind ? <span className="cl-field-error">{errors.kind}</span> : null}
        </Card>
        <Card title="Details">
          <fieldset className="cl-fieldset cl-form" disabled={pending}>
            <Field label="Name" help="People see it on the sign-in and consent pages." error={errors.name}>
              <input
                className="cl-input"
                name="name"
                required
                autoComplete="off"
                placeholder="Acme Reports"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            {KINDS[kind].redirects ? (
              <Field
                label="Redirect URIs"
                help="Where Clavia sends the browser back with a code. One per line, matched exactly."
                error={errors.redirect_uris}
              >
                <textarea
                  className="cl-textarea"
                  name="redirect_uris"
                  rows={3}
                  spellCheck={false}
                  placeholder="https://app.example/callback"
                  value={redirectUris}
                  onChange={(event) => setRedirectUris(event.target.value)}
                />
              </Field>
            ) : null}
            <Switch
              label="Yours (first-party)"
              help="It can skip consent and be granted the Management API. Fixed once created: a third-party application stays third-party, and a first-party one stays yours."
              name="is_first_party"
              checked={firstParty}
              onChange={setFirstParty}
            />
          </fieldset>
        </Card>
        <div className="cl-form-actions">
          <Button href="/applications">Cancel</Button>
          <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
            Create application
          </Button>
        </div>
      </form>
      {credentials?.secret != null ? (
        <ClientSecretDialog
          open
          title={`${credentials.name} is created`}
          intro="Its client ID and secret go in its configuration. This is the only time the secret is shown."
          clientId={credentials.clientId}
          secret={credentials.secret}
          doneLabel="Open the application"
          onDone={() => router.push(`/applications/${encodeURIComponent(credentials.clientId)}` as Route)}
        />
      ) : null}
    </>
  );
}

/** One kind: a radio and what it is, the whole card its label. */
function KindOption({ kind, checked, onSelect }: { kind: Kind; checked: boolean; onSelect: (kind: Kind) => void }) {
  const id = useId();

  return (
    <label className="cl-option">
      <input
        type="radio"
        name="kind"
        value={kind}
        checked={checked}
        aria-describedby={`${id}-help`}
        onChange={() => onSelect(kind)}
      />
      <span className="cl-toggle-text">
        <span className="cl-field-label">{KINDS[kind].label}</span>
        <span id={`${id}-help`} className="cl-field-help">
          {KINDS[kind].description}
        </span>
      </span>
    </label>
  );
}
