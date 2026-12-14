"use client";

import { useId, useState, useTransition } from "react";

import { ACCESS_TOKEN_FORMAT_OPTIONS } from "@/components/app/access-token-format";
import { mfaPolicyOptions } from "@/components/app/mfa-policy";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Card, ChangeBar, ConsequenceDialog, Field, Notice, Switch } from "@/components/clavia";
import type { ResourceServer } from "@/core/management/schemas";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

import { saveApiSettings } from "../actions";
import {
  type ApiSettingName,
  type ApiSettingsDraft,
  changeBarText,
  changesOf,
  consequencesOf,
  draftOf,
  patchOf,
} from "./settings";

/**
 * Everything about how tokens for the API are decided and what they look like, saved as a whole through the change
 * bar. A change that can stop something live (a format the API cannot read, roles enforced, unvetted applications
 * refused, a stronger sign-in) asks first and says what breaks; anything else saves at once, and the bar says what the
 * API must then do. A system API's policies are the server's, shown but never sent. Without update:resource_servers
 * the form is read only, and says why.
 */
export function ApiSettingsForm({ resourceServer, editable }: { resourceServer: ResourceServer; editable: boolean }) {
  const system = resourceServer.is_system;
  // The form starts again from the API whenever Clavia's copy changes (a save, another operator's).
  const signature = JSON.stringify(draftOf(resourceServer));
  const [seen, setSeen] = useState(signature);
  const [draft, setDraft] = useState<ApiSettingsDraft>(() => draftOf(resourceServer));
  if (seen !== signature) {
    setSeen(signature);
    setDraft(draftOf(resourceServer));
  }
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  const [asking, setAsking] = useState(false);
  useActionFeedback(state);

  const changes = changesOf(resourceServer, draft);
  const consequences = consequencesOf(resourceServer, draft, changes);
  const asks = consequences.flatMap(({ asks }) => (asks === null ? [] : [asks]));
  const bar = changeBarText(changes, consequences);
  const name = draft.name.trim() || resourceServer.name;
  const set = <K extends ApiSettingName>(setting: K, value: ApiSettingsDraft[K]) =>
    setDraft((current) => ({ ...current, [setting]: value }));
  const error = (setting: ApiSettingName) => fieldError(state, setting);

  const save = () =>
    startTransition(async () => {
      const answer = await saveApiSettings(resourceServer.id, patchOf(draft, changes));
      setAsking(false);
      setState(answer);
    });
  const askOrSave = () => {
    if (changes.length === 0 || pending) return;
    if (asks.length > 0) {
      setAsking(true);
    } else {
      save();
    }
  };

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        askOrSave();
      }}
    >
      {!editable ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:resource_servers</code>, which changing these
          settings needs.
        </Notice>
      ) : null}
      <fieldset disabled={!editable || pending} className="cl-fieldset flex flex-col gap-6">
        <Card title="Basics">
          <div className="cl-form">
            <Field label="Name" help="What operators and the consent screen call it." error={error("name")}>
              <input
                className="cl-input"
                name="name"
                required
                maxLength={200}
                autoComplete="off"
                value={draft.name}
                onChange={(event) => set("name", event.target.value)}
              />
            </Field>
            <Field label="Audience" help="Tokens name it in aud. Fixed when the API was created.">
              <input className="cl-input cl-input-mono" value={resourceServer.identifier} readOnly />
            </Field>
          </div>
        </Card>

        <Card
          title="Tokens"
          description={
            system
              ? "The server's own API always enforces roles, never lets consent be skipped and never admits unvetted applications. Its format and sign-in strength are yours."
              : "How tokens for this API are decided and what they look like."
          }
        >
          <div className="cl-form">
            <Switch
              label="Enforce roles"
              help="A person's token carries only what their roles grant here. Someone holding nothing is refused."
              checked={draft.enforce_policies}
              disabled={system}
              onChange={(checked) => set("enforce_policies", checked)}
            />
            <Switch
              label="Your applications skip consent"
              help="First-party applications are not asked to show the consent screen for it. Third-party ones always are."
              checked={draft.allow_skipping_consent}
              disabled={system}
              onChange={(checked) => set("allow_skipping_consent", checked)}
            />
            {system ? null : (
              <Switch
                label="Accept unvetted applications"
                help="Applications that registered themselves with no initial access token may get tokens for it. Nobody has checked them. Applications you registered, or let in with an access token, are not concerned."
                checked={draft.allow_openly_registered_clients}
                onChange={(checked) => set("allow_openly_registered_clients", checked)}
              />
            )}
            <Options
              legend="Token format"
              name="access_token_format"
              options={ACCESS_TOKEN_FORMAT_OPTIONS}
              value={draft.access_token_format}
              error={error("access_token_format")}
              onChange={(format) => set("access_token_format", format)}
            />
            <Options
              legend="Sign-in strength"
              name="mfa_policy"
              options={mfaPolicyOptions(system ? "system" : "api")}
              value={draft.mfa_policy}
              error={error("mfa_policy")}
              onChange={(policy) => set("mfa_policy", policy)}
            />
          </div>
        </Card>
      </fieldset>

      {editable && changes.length > 0 ? (
        <ChangeBar
          title={bar.title}
          saveLabel={bar.saveLabel}
          saving={pending}
          onSave={askOrSave}
          onDiscard={() => {
            setDraft(draftOf(resourceServer));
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
        steps={asks.map(({ step }) => step)}
        stops={[...new Set(asks.map(({ stops }) => stops))].join(" ")}
        keeps={[...new Set(asks.map(({ keeps }) => keeps))].join(" ")}
        requirement="Needs update:resource_servers: you hold it."
        confirmLabel={changes.length === 1 ? "Save change" : `Save ${changes.length} changes`}
        cancelLabel="Keep editing"
        onConfirm={save}
        onCancel={() => setAsking(false)}
      >
        Save it once {name} and the applications calling it are ready: it applies from the next token.
      </ConsequenceDialog>
    </form>
  );
}

/** One choice of several, each with what it means: radio cards, labelled by their legend. */
function Options<T extends string>({
  legend,
  name,
  options,
  value,
  error,
  onChange,
}: {
  legend: string;
  name: string;
  options: readonly { value: T; label: string; description: string }[];
  value: T;
  error: string | undefined;
  onChange: (value: T) => void;
}) {
  const id = useId();

  return (
    <fieldset className="cl-options" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="cl-field-label">{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className="cl-option">
          <input
            type="radio"
            name={name}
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
