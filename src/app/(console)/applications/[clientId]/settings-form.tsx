"use client";

import { useId, useState, useTransition } from "react";

import { ChangedMeanwhileNotice } from "@/components/app/changed-meanwhile-notice";
import { mfaPolicyOptions } from "@/components/app/mfa-policy";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useKeptDraft } from "@/components/app/use-kept-draft";
import { Card, ChangeBar, ConsequenceDialog, Field, Notice, Switch } from "@/components/clavia";
import type { Client, GrantType, MfaPolicy, OrganizationUsage } from "@/core/management/schemas";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

import { saveApplicationSettings } from "../actions";
import { GRANT_HELP, GRANT_LABELS, GRANTS, grantUnavailable } from "../kinds";
import {
  changeBarText,
  changesOf,
  consequencesOf,
  draftOf,
  isInPlay,
  keptOver,
  patchOf,
  type SettingName,
  type SettingsDraft,
} from "./settings";

/**
 * Everything about how the application signs people in and out, saved as a whole through the change bar. Requiring
 * DPoP or PAR, or a stronger sign-in, can stop an application already live from working, so saving it asks first and
 * says what breaks; anything else, loosening them included, saves at once. Without update:clients the form is read only, and says why.
 */
export function SettingsForm({
  client,
  editable,
  dashboard,
}: {
  client: Client;
  editable: boolean;
  /** Whether this is the dashboard's own application, which sends no DPoP proofs. */
  dashboard: boolean;
}) {
  const confidential = client.client_type === "confidential";
  const context = { confidential, dashboard };
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  // The form starts again from the application whenever Clavia's copy changes (a save, another operator's), except
  // after a save refused because it changed meanwhile: the operator's changes are then kept over the new copy.
  const { draft, setDraft, discard } = useKeptDraft(draftOf(client), state, pending, keptOver);
  const [asking, setAsking] = useState(false);
  useActionFeedback(state);

  const changes = changesOf(client, draft, context);
  const consequences = consequencesOf(client, draft, changes);
  const name = draft.name.trim() || client.name;
  const bar = changeBarText(changes, consequences, name);
  const shown = (setting: SettingName) => isInPlay(setting, client, draft, context);
  const set = <K extends SettingName>(setting: K, value: SettingsDraft[K]) =>
    setDraft((current) => ({ ...current, [setting]: value }));
  const error = (setting: SettingName) => fieldError(state, setting);

  const save = () =>
    startTransition(async () => {
      const answer = await saveApplicationSettings(client.client_id, patchOf(draft, changes));
      setAsking(false);
      setState(answer);
    });
  const askOrSave = () => {
    if (changes.length === 0 || pending) return;
    if (consequences.length > 0) {
      setAsking(true);
    } else {
      save();
    }
  };

  const grantsPeople = draft.grant_types.includes("authorization_code");

  return (
    <form
      className="cl-flow"
      onSubmit={(event) => {
        event.preventDefault();
        askOrSave();
      }}
    >
      {!editable ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:clients</code>, which changing these settings needs.
        </Notice>
      ) : null}
      <ChangedMeanwhileNotice state={state} />
      <fieldset disabled={!editable || pending} className="cl-fieldset cl-flow">
        <Card title="Basics">
          <div className="cl-form">
            <Field label="Name" help="People see it on the sign-in and consent pages." error={error("name")}>
              <input
                className="cl-input"
                name="name"
                required
                autoComplete="off"
                value={draft.name}
                onChange={(event) => set("name", event.target.value)}
              />
            </Field>
            {shown("redirect_uris") ? (
              <Field
                label="Redirect URIs"
                help="One per line. Matched exactly, character for character: no wildcard, no prefix."
                error={error("redirect_uris")}
              >
                <textarea
                  className="cl-textarea"
                  name="redirect_uris"
                  rows={3}
                  spellCheck={false}
                  placeholder="https://app.example/callback"
                  value={draft.redirect_uris}
                  onChange={(event) => set("redirect_uris", event.target.value)}
                />
              </Field>
            ) : null}
          </div>
        </Card>

        <Card
          title="Grants"
          description="What it may ask a token with. Clavia refuses a combination that could never work, and says which."
        >
          <div className="cl-form">
            <fieldset className="cl-options">
              <legend className="cl-sr-only">Grants</legend>
              <div className="cl-checks">
                {GRANTS.map((grant) => (
                  <GrantCheck
                    key={grant}
                    grant={grant}
                    checked={draft.grant_types.includes(grant)}
                    unavailable={grantUnavailable(grant, client)}
                    onChange={(checked) =>
                      set(
                        "grant_types",
                        checked ? [...draft.grant_types, grant] : draft.grant_types.filter((held) => held !== grant),
                      )
                    }
                  />
                ))}
              </div>
              {error("grant_types") ? <span className="cl-field-error">{error("grant_types")}</span> : null}
            </fieldset>
            {shown("token_endpoint_auth_method") ? (
              <Field
                label="Client authentication"
                help="How it presents its secret at the token endpoint: that way and no other."
                error={error("token_endpoint_auth_method")}
              >
                <select
                  className="cl-select"
                  name="token_endpoint_auth_method"
                  value={draft.token_endpoint_auth_method}
                  onChange={(event) =>
                    set("token_endpoint_auth_method", event.target.value as SettingsDraft["token_endpoint_auth_method"])
                  }
                >
                  <option value="client_secret_basic">In the Authorization header (client_secret_basic)</option>
                  <option value="client_secret_post">In the form body (client_secret_post)</option>
                </select>
              </Field>
            ) : null}
          </div>
        </Card>

        <Card
          title="Security"
          description="Turning one on, or raising the sign-in strength, can stop a live application working if it is not ready for it, so saving it asks you first."
        >
          <div className="cl-form">
            {shown("mfa_policy") ? (
              <StrengthOptions
                value={draft.mfa_policy}
                error={error("mfa_policy")}
                onChange={(policy) => set("mfa_policy", policy)}
              />
            ) : null}
            {grantsPeople ? (
              confidential ? (
                <Switch
                  label="Require PKCE"
                  help="Codes are redeemed only with their verifier. Off only for a confidential application that cannot send PKCE: its OpenID Connect requests must then carry a nonce, which binds the code instead."
                  checked={draft.require_pkce}
                  onChange={(checked) => set("require_pkce", checked)}
                />
              ) : (
                <Switch
                  label="Require PKCE"
                  help="Always, for a public application: nothing else proves a code is redeemed by whoever asked for it."
                  checked
                  disabled
                />
              )
            ) : null}
            <Switch
              label="Require DPoP"
              help={
                dashboard ? (
                  "This is the dashboard's own application. It sends no DPoP proofs, so requiring them would lock every operator out."
                ) : (
                  <>
                    Every token it is issued is bound to a key it holds (RFC 9449): a stolen token is useless without
                    that key. Turn it on only once the application sends a <code className="cl-word">DPoP</code> proof
                    with each token request and each API call.
                  </>
                )
              }
              checked={draft.dpop_bound_access_tokens}
              disabled={dashboard}
              onChange={(checked) => set("dpop_bound_access_tokens", checked)}
            />
            {shown("require_pushed_authorization_requests") ? (
              <Switch
                label="Require PAR (Pushed Authorization Requests)"
                help={
                  <>
                    It pushes each sign-in request to Clavia over the back channel first (RFC 9126), then the browser
                    carries only a reference: its parameters never reach the address bar.
                    {dashboard
                      ? " The dashboard pushes its own requests, so requiring it here locks nobody out."
                      : null}
                  </>
                }
                checked={draft.require_pushed_authorization_requests}
                onChange={(checked) => set("require_pushed_authorization_requests", checked)}
              />
            ) : null}
          </div>
        </Card>

        {shown("organization_usage") ? (
          <Card
            title="Organizations"
            description="Whether its requests name one of your organizations: its tokens then say which (org_id, org_name), and only a member is answered."
          >
            <OrganizationOptions
              value={draft.organization_usage}
              error={error("organization_usage")}
              onChange={(usage) => set("organization_usage", usage)}
            />
          </Card>
        ) : null}

        {shown("backchannel_logout_uri") ? (
          <Card title="Sign-out" description="Where people go after signing out, and how the application is told.">
            <div className="cl-form">
              <Field
                label="Sign-out redirect URIs"
                optional
                help="Where people may be sent after signing out (RP-Initiated Logout). One per line, matched exactly."
                error={error("post_logout_redirect_uris")}
              >
                <textarea
                  className="cl-textarea"
                  name="post_logout_redirect_uris"
                  rows={2}
                  spellCheck={false}
                  placeholder="https://app.example/signed-out"
                  value={draft.post_logout_redirect_uris}
                  onChange={(event) => set("post_logout_redirect_uris", event.target.value)}
                />
              </Field>
              <Field
                label="Back-channel logout URI"
                optional
                help="Clavia posts a logout token here when a session the application signed in through ends."
                error={error("backchannel_logout_uri")}
              >
                <input
                  className="cl-input cl-input-mono"
                  type="url"
                  name="backchannel_logout_uri"
                  placeholder="https://app.example/backchannel-logout"
                  value={draft.backchannel_logout_uri}
                  onChange={(event) => set("backchannel_logout_uri", event.target.value)}
                />
              </Field>
              <Switch
                label="Needs the session ID"
                help={
                  <>
                    The application expects <code className="cl-word">sid</code> in the logout token. Clavia always
                    sends it.
                  </>
                }
                checked={draft.backchannel_logout_session_required}
                onChange={(checked) => set("backchannel_logout_session_required", checked)}
              />
            </div>
          </Card>
        ) : null}
      </fieldset>

      {editable && changes.length > 0 ? (
        <ChangeBar
          title={bar.title}
          saveLabel={bar.saveLabel}
          saving={pending}
          onSave={askOrSave}
          onDiscard={() => {
            discard();
            setState(IDLE);
          }}
        >
          {bar.body}
        </ChangeBar>
      ) : null}

      <ConsequenceDialog
        open={asking}
        pending={pending}
        title={changes.length === 1 ? `Save this change to ${name}?` : `Save ${changes.length} changes to ${name}?`}
        steps={consequences.map(({ step }) => step)}
        stops={<Sentences of={consequences.map(({ stops }) => stops)} />}
        keeps={<Sentences of={consequences.map(({ keeps }) => keeps)} />}
        requirement="Needs update:clients: you hold it."
        confirmLabel={changes.length === 1 ? "Save change" : `Save ${changes.length} changes`}
        cancelLabel="Keep editing"
        onConfirm={save}
        onCancel={() => setAsking(false)}
      >
        Save it once {name} is ready for it: it applies from its next request.
      </ConsequenceDialog>
    </form>
  );
}

/** Several consequences' sentences, one after the other, each said once. */
function Sentences({ of }: { of: readonly string[] }) {
  return <>{[...new Set(of)].join(" ")}</>;
}

/** One grant: a checkbox, what it lets the application do, or why it cannot hold it. */
function GrantCheck({
  grant,
  checked,
  unavailable,
  onChange,
}: {
  grant: GrantType;
  checked: boolean;
  unavailable: string | null;
  onChange: (checked: boolean) => void;
}) {
  // A grant it cannot hold can still be taken away, should it hold it anyway.
  const disabled = unavailable !== null && !checked;

  return (
    <label>
      <input
        type="checkbox"
        name="grant_types"
        value={grant}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        {GRANT_LABELS[grant]}
        <span className="cl-sub">{disabled ? unavailable : GRANT_HELP[grant]}</span>
      </span>
    </label>
  );
}

/** How strong a sign-in through the application must be: one of three, each with what it asks of people. */
function StrengthOptions({
  value,
  error,
  onChange,
}: {
  value: MfaPolicy;
  error: string | undefined;
  onChange: (policy: MfaPolicy) => void;
}) {
  const id = useId();

  return (
    <fieldset className="cl-options" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="cl-field-label">Sign-in strength</legend>
      {mfaPolicyOptions("application").map((option) => (
        <label key={option.value} className="cl-option">
          <input
            type="radio"
            name="mfa_policy"
            value={option.value}
            checked={value === option.value}
            aria-describedby={`${id}-${option.value}`}
            onChange={() => onChange(option.value)}
          />
          <span className="cl-toggle-text">
            <span className="cl-field-label">{option.label}</span>
            <span id={`${id}-${option.value}`} className="cl-field-help">
              {option.description}
            </span>
          </span>
        </label>
      ))}
      {error ? (
        <span id={`${id}-error`} className="cl-field-error">
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}

const ORGANIZATION_OPTIONS: readonly Readonly<{ value: OrganizationUsage; label: string; description: string }>[] = [
  {
    value: "deny",
    label: "Never",
    description: "A request naming an organization is refused. For an application that serves your tenant as a whole.",
  },
  {
    value: "allow",
    label: "When it names one",
    description: "A request may name an organization (organization=…); it is then answered for a member only.",
  },
  {
    value: "require",
    label: "Always",
    description:
      "Every request is for an organization: a person choosing one after signing in when the request names none, a device naming one.",
  },
];

/** Whether its requests name an organization: one of three, each with what it means for a request. */
function OrganizationOptions({
  value,
  error,
  onChange,
}: {
  value: OrganizationUsage;
  error: string | undefined;
  onChange: (usage: OrganizationUsage) => void;
}) {
  const id = useId();

  return (
    <fieldset className="cl-options" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="cl-field-label">Requests name an organization</legend>
      {ORGANIZATION_OPTIONS.map((option) => (
        <label key={option.value} className="cl-option">
          <input
            type="radio"
            name="organization_usage"
            value={option.value}
            checked={value === option.value}
            aria-describedby={`${id}-${option.value}`}
            onChange={() => onChange(option.value)}
          />
          <span className="cl-toggle-text">
            <span className="cl-field-label">{option.label}</span>
            <span id={`${id}-${option.value}`} className="cl-field-help">
              {option.description}
            </span>
          </span>
        </label>
      ))}
      {error ? (
        <span id={`${id}-error`} className="cl-field-error">
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}
