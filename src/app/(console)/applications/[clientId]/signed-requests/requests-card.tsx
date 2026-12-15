"use client";

import { startTransition, useActionState, useState } from "react";

import { ChangedMeanwhileNotice } from "@/components/app/changed-meanwhile-notice";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useKeptDraft } from "@/components/app/use-kept-draft";
import { Button, Card, ConsequenceDialog, Field, Notice, Switch } from "@/components/clavia";
import {
  DEFAULT_CONTENT_ENCRYPTION,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import type {
  RequestObjectEncryptionAlg,
  RequestObjectEncryptionEnc,
  RequestObjectSigningAlg,
} from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { saveRequests } from "./actions";
import { keptRequests, type RequestsDraft, requestsDraftOf, requestsPatchOf } from "./requests";

/**
 * What Clavia requires of the application's request objects and what it accepts (RFC 9101): whether every
 * authorization request must come signed, the one algorithm it signs with, and how it encrypts them to Clavia's
 * encryption key, when it declared that (OpenID Connect Dynamic Client Registration §2). Requiring signed requests is
 * confirmed first: Clavia then refuses everything else it sends. Saving sends only what changed; when Clavia refuses
 * it because the application changed meanwhile, the card shows the application as it is now with the operator's
 * changes kept (issue 256).
 */
export function RequestsCard({
  clientId,
  name,
  algorithm,
  requireSigned,
  encryptionAlgorithm,
  contentEncryption,
  requirePushed,
  hasKeys,
  editable,
  dashboard,
}: {
  clientId: string;
  name: string;
  algorithm: RequestObjectSigningAlg | null;
  requireSigned: boolean;
  encryptionAlgorithm: RequestObjectEncryptionAlg | null;
  contentEncryption: RequestObjectEncryptionEnc | null;
  requirePushed: boolean;
  hasKeys: boolean;
  editable: boolean;
  dashboard: boolean;
}) {
  const copy = requestsDraftOf({
    require_signed_request_object: requireSigned,
    request_object_signing_alg: algorithm,
    request_object_encryption_alg: encryptionAlgorithm,
    request_object_encryption_enc: contentEncryption,
  });
  const [confirming, setConfirming] = useState(false);
  const [state, submit, saving] = useActionState(saveRequests.bind(null, clientId), IDLE);
  const { draft, setDraft } = useKeptDraft(copy, state, saving, keptRequests);
  useActionFeedback(state, () => setConfirming(false));
  const set = <K extends keyof RequestsDraft>(setting: K, value: RequestsDraft[K]) =>
    setDraft((current) => ({ ...current, [setting]: value }));
  const patch = requestsPatchOf(copy, draft);
  const changed = Object.keys(patch).length > 0;
  const requiring = draft.require_signed_request_object && !requireSigned;
  const declared = draft.request_object_encryption_alg;
  const send = () => startTransition(() => submit(patch));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!changed || saving) return;
        if (requiring) {
          setConfirming(true);
        } else {
          send();
        }
      }}
    >
      <Card
        title="Requests"
        description={`What Clavia requires of the request objects ${name} sends, and what it accepts. Signing proves a request was not changed on its way; encrypting it to Clavia's encryption key keeps it from anyone else, the browser's address bar included.${requirePushed ? " It pushes its requests, so a signed one goes to /oauth2/par." : ""}`}
        footer={
          editable ? (
            <Button type="submit" variant="primary" disabled={!changed || saving} aria-busy={saving}>
              Save requests
            </Button>
          ) : null
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:clients</code>, which changing what Clavia accepts
            needs.
          </Notice>
        ) : null}
        {changed ? <ChangedMeanwhileNotice state={state} /> : null}
        <fieldset className="cl-fieldset cl-form" disabled={!editable || saving}>
          <Switch
            name="require_signed_request_object"
            label="Require signed requests"
            help={
              dashboard
                ? "This is the dashboard's own application. It does not sign its requests, so requiring it would lock every operator out."
                : hasKeys
                  ? "Clavia refuses any authorization request it does not sign, at /oauth2/par and /oauth2/authorize. A signed request stays signed through sign-in and consent."
                  : "Register its keys first: Clavia needs them to verify what it signs."
            }
            checked={draft.require_signed_request_object}
            onChange={(checked) => set("require_signed_request_object", checked)}
            disabled={dashboard || (!hasKeys && !requireSigned)}
          />
          {fieldError(state, "require_signed_request_object") !== undefined ? (
            <p role="alert" className="cl-field-error">
              {fieldError(state, "require_signed_request_object")}
            </p>
          ) : null}
          <Field
            label="Signing algorithm"
            help="Pinning one stops a key being used under another. Its keys must suit it."
            error={fieldError(state, "request_object_signing_alg")}
          >
            <select
              className="cl-select cl-narrow"
              name="request_object_signing_alg"
              value={draft.request_object_signing_alg}
              onChange={(event) =>
                set("request_object_signing_alg", event.target.value as RequestsDraft["request_object_signing_alg"])
              }
            >
              <option value="any">Any its keys suit</option>
              {REQUEST_OBJECT_ALGORITHMS.map((alg) => (
                <option key={alg} value={alg}>
                  {alg}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Encryption algorithm"
            help="How it encrypts each request's content key to Clavia's encryption key. Declaring one makes Clavia refuse a request encrypted any other way; Clavia decrypts with its own key."
            error={fieldError(state, "request_object_encryption_alg")}
          >
            <select
              className="cl-select cl-narrow"
              name="request_object_encryption_alg"
              value={declared}
              onChange={(event) =>
                set(
                  "request_object_encryption_alg",
                  event.target.value as RequestsDraft["request_object_encryption_alg"],
                )
              }
            >
              <option value="any">Any Clavia accepts</option>
              {REQUEST_OBJECT_ENCRYPTION_ALGORITHMS.map((alg) => (
                <option key={alg} value={alg}>
                  {alg}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Content encryption"
            help={
              declared !== "any"
                ? `Left as the default, it must use ${DEFAULT_CONTENT_ENCRYPTION}, as OpenID Connect registration says.`
                : "Choose an encryption algorithm first: a content encryption goes with one."
            }
            error={fieldError(state, "request_object_encryption_enc")}
          >
            <select
              className="cl-select cl-narrow"
              name="request_object_encryption_enc"
              value={draft.request_object_encryption_enc}
              onChange={(event) =>
                set(
                  "request_object_encryption_enc",
                  event.target.value as RequestsDraft["request_object_encryption_enc"],
                )
              }
              disabled={declared === "any"}
            >
              <option value="default">{DEFAULT_CONTENT_ENCRYPTION} (the default)</option>
              {REQUEST_OBJECT_CONTENT_ENCRYPTIONS.map((enc) => (
                <option key={enc} value={enc}>
                  {enc}
                </option>
              ))}
            </select>
          </Field>
        </fieldset>
      </Card>
      <ConsequenceDialog
        open={confirming}
        title={`Require ${name} to sign every request?`}
        steps={[
          `Clavia refuses any authorization request ${name} does not sign with one of its keys.`,
          "An unsigned request already on its way, held for sign-in or consent, is refused when it comes back.",
        ]}
        stops={`Every unsigned request of ${name}: if it does not sign yet, nobody can sign in to it.`}
        keeps="Its signed requests, its sessions and its tokens. Stop requiring it to undo."
        requirement="Needs update:clients: you hold it."
        confirmLabel="Require signed requests"
        onConfirm={() => {
          // The dialog closes and the card's own button says it is saving; a refusal shows in the card.
          setConfirming(false);
          send();
        }}
        onCancel={() => setConfirming(false)}
      />
    </form>
  );
}
