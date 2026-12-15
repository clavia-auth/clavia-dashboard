"use client";

import { startTransition, useActionState } from "react";

import { ChangedMeanwhileNotice } from "@/components/app/changed-meanwhile-notice";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useKeptDraft } from "@/components/app/use-kept-draft";
import { Button, Card, Field, Notice, Switch } from "@/components/clavia";
import { isEnterprise } from "@/core/connections";
import type { Connection } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { updateConnection } from "../actions";
import {
  type ConnectionDraft,
  connectionDraftOf,
  connectionPatchOf,
  type ConnectionSetting,
  keptConnection,
} from "./settings";

/**
 * A sign-in method's settings, saved as one card: how the sign-in page names it, whether third-party applications
 * offer it, and what its kind adds (a pool's self-service, the passkey offer, provisioning only, an OpenID provider's
 * client). Whether it is on is not here: switching it off goes through More, with what stops said first. Saving sends
 * only what changed; when Clavia refuses it because the sign-in method changed meanwhile, the card shows it as it is
 * now with the operator's changes kept, for them to review and save again (issue 256).
 */
export function SettingsForm({ connection, editable }: { connection: Connection; editable: boolean }) {
  const [state, action, pending] = useActionState(
    updateConnection.bind(null, connection.name, connection.strategy),
    IDLE,
  );
  const copy = connectionDraftOf(connection);
  const { draft, setDraft, discard } = useKeptDraft(copy, state, pending, keptConnection);
  useActionFeedback(state);
  const set = <K extends ConnectionSetting>(setting: K, value: ConnectionDraft[K]) =>
    setDraft((current) => ({ ...current, [setting]: value }));
  const changes = connectionPatchOf(connection.strategy, copy, draft);
  const changed = Object.keys(changes).length > 0;
  const pool = connection.strategy === "database";
  const oidc = connection.strategy === "oidc";
  // A pool or the `email` connection (the passwordless one) may offer a passkey after sign-in; no other kind.
  const offersPasskeys = pool || connection.strategy === "passwordless";

  return (
    <form
      onSubmit={(event) => {
        // Sent by hand rather than as the form's action, which React follows with a reset of the form: the changes
        // kept after a refusal would be lost.
        event.preventDefault();
        if (changed && !pending) startTransition(() => action(changes));
      }}
    >
      <Card
        title="Settings"
        description="How this sign-in method appears, and who it takes."
        footer={
          editable ? (
            <>
              <Button variant="quiet" disabled={!changed || pending} onClick={discard}>
                Discard
              </Button>
              <Button type="submit" variant="primary" disabled={!changed || pending} aria-busy={pending}>
                Save settings
              </Button>
            </>
          ) : undefined
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:connections</code>, which changing this needs.
          </Notice>
        ) : null}
        {changed ? <ChangedMeanwhileNotice state={state} /> : null}
        <fieldset disabled={!editable || pending} className="cl-form cl-fieldset">
          <Field
            label="Display name"
            help={`On the sign-in page: “Continue with ${connection.display_name}”.`}
            error={fieldError(state, "display_name")}
          >
            <input
              name="display_name"
              className="cl-input"
              value={draft.display_name}
              onChange={(event) => set("display_name", event.target.value)}
              required
              maxLength={100}
            />
          </Field>
          <Switch
            label="Domain sign-in method"
            help="Third-party applications offer it too. They offer domain sign-in methods and no others; your own applications offer the ones on their list."
            name="is_domain_connection"
            checked={draft.is_domain_connection}
            onChange={(checked) => set("is_domain_connection", checked)}
          />
          {pool ? (
            <>
              <Switch
                label="Open sign-up"
                help="People may create their own account here, from the sign-in page of an application that offers it."
                name="allow_sign_up"
                checked={draft.allow_sign_up}
                onChange={(checked) => set("allow_sign_up", checked)}
              />
              <Switch
                label="Verified address required"
                help="An account signs in with its password only once it has followed the link it is emailed. Keep it on with open sign-up, so nobody can register someone else's address. Without working mail, Clavia does not offer sign-up here."
                name="require_verified_email"
                checked={draft.require_verified_email}
                onChange={(checked) => set("require_verified_email", checked)}
              />
            </>
          ) : null}
          {offersPasskeys ? (
            <Switch
              label="Offer a passkey after sign-in"
              help="Someone who signed in without a passkey is offered to make one, at most every so many days (the server's setting), and may always say not now. It applies from the next sign-in."
              name="offer_passkeys"
              checked={draft.offer_passkeys}
              onChange={(checked) => set("offer_passkeys", checked)}
            />
          ) : null}
          {isEnterprise(connection.strategy) ? (
            <Switch
              label="Only people a directory provisioned"
              help="Nobody else's account is created by signing in, and somebody the directory removes cannot come back. Set up provisioning first: until the directory has provisioned people, nobody signs in."
              name="require_provisioning"
              checked={draft.require_provisioning}
              onChange={(checked) => set("require_provisioning", checked)}
            />
          ) : null}
          {oidc ? (
            <>
              <Field
                label="Issuer"
                help="Clavia reads the provider's discovery document from it, over https."
                error={fieldError(state, "oidc_issuer")}
              >
                <input
                  name="oidc_issuer"
                  type="url"
                  className="cl-input cl-input-mono"
                  value={draft.oidc_issuer}
                  onChange={(event) => set("oidc_issuer", event.target.value)}
                />
              </Field>
              <div className="cl-row">
                <Field label="Client ID" error={fieldError(state, "oidc_client_id")}>
                  <input
                    name="oidc_client_id"
                    className="cl-input cl-input-mono"
                    autoComplete="off"
                    value={draft.oidc_client_id}
                    onChange={(event) => set("oidc_client_id", event.target.value)}
                  />
                </Field>
                <Field
                  label="New client secret"
                  optional
                  help="Leave it empty to keep the secret Clavia holds."
                  error={fieldError(state, "oidc_client_secret")}
                >
                  <input
                    name="oidc_client_secret"
                    type="password"
                    className="cl-input"
                    autoComplete="off"
                    placeholder="Unchanged"
                    value={draft.oidc_client_secret}
                    onChange={(event) => set("oidc_client_secret", event.target.value)}
                  />
                </Field>
              </div>
              <Field label="Scope" optional error={fieldError(state, "oidc_scope")}>
                <input
                  name="oidc_scope"
                  className="cl-input cl-input-mono"
                  placeholder="openid email profile"
                  value={draft.oidc_scope}
                  onChange={(event) => set("oidc_scope", event.target.value)}
                />
              </Field>
            </>
          ) : null}
        </fieldset>
      </Card>
    </form>
  );
}
