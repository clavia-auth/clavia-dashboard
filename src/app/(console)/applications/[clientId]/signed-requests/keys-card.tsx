"use client";

import { startTransition, useActionState, useState } from "react";

import { ChangedMeanwhileNotice } from "@/components/app/changed-meanwhile-notice";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useKeptDraft } from "@/components/app/use-kept-draft";
import { Button, Card, ConsequenceDialog, Field, Notice } from "@/components/clavia";
import { keyType, readPastedKeys } from "@/core/client-keys";
import { keepEdits } from "@/core/drafts";
import type { ClientJwks } from "@/core/management/schemas";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

import { saveKeys } from "./actions";

type Source = "keys" | "url" | "none";

/** The card as the operator edits it: where the keys are, the keys pasted, the URL typed. */
type KeysDraft = { source: Source; pasted: string; url: string };

const SOURCES: readonly { value: Source; label: string; help: string }[] = [
  { value: "keys", label: "Registered here", help: "Paste its public keys. Replacing them is how it rotates." },
  {
    value: "url",
    label: "Published at a URL",
    help: "Clavia reads them there, keeps them an hour, and reads them again for a key it has not seen.",
  },
  { value: "none", label: "None", help: "It signs nothing, and cannot be required to." },
];

/**
 * The public keys Clavia verifies the application's request objects with: registered here (a JWK Set) or published at
 * a URL. The application keeps the private halves and signs with them; a private key pasted here is refused before it
 * leaves the browser. Removing them is confirmed first: Clavia then verifies nothing it signs. When Clavia refuses a
 * save because the application changed meanwhile, the card shows its keys as they are now and keeps what the operator
 * chose, pasted or typed (issue 256), submitted without React's reset of the form's fields.
 */
export function KeysCard({
  clientId,
  name,
  jwks,
  jwksUri,
  requireSigned,
  editable,
}: {
  clientId: string;
  name: string;
  jwks: ClientJwks | null;
  jwksUri: string | null;
  requireSigned: boolean;
  editable: boolean;
}) {
  const current: Source = jwks !== null ? "keys" : jwksUri !== null ? "url" : "none";
  const [confirming, setConfirming] = useState(false);
  const [state, submit, saving] = useActionState(saveKeys.bind(null, clientId), IDLE);
  const { draft, setDraft } = useKeptDraft<KeysDraft>(
    { source: current, pasted: "", url: jwksUri ?? "" },
    state,
    saving,
    keepEdits,
  );
  const { source, pasted, url } = draft;
  const set = <K extends keyof KeysDraft>(field: K, value: KeysDraft[K]) =>
    setDraft((current) => ({ ...current, [field]: value }));
  // A save that went through starts the draft again from Clavia's copy: the keys pasted are gone from the field.
  useActionFeedback(state, () => setConfirming(false));
  const send = () => {
    const data = new FormData();
    data.set("source", source);
    data.set("jwks", pasted);
    data.set("jwks_uri", url);
    startTransition(() => submit(data));
  };
  // Said as it is typed: a private key is refused here, never sent.
  const leaked = source === "keys" && pasted.trim() !== "" ? readPastedKeys(pasted) : null;
  const warning = leaked !== null && !leaked.ok && leaked.reason === "private" ? leaked.message : undefined;
  const removing = source === "none";

  return (
    <form
      onSubmit={(event) => {
        // Sent by hand rather than as the form's action, which React follows with a reset of the form: what the
        // operator pasted or typed would be lost when the save is refused.
        event.preventDefault();
        if (removing) {
          setConfirming(true);
        } else {
          send();
        }
      }}
    >
      <Card
        title="Its public keys"
        description={`${name} signs its request objects with private keys it keeps. Clavia verifies each one with these public keys: RSA of at least 2048 bits, EC on P-256 or Ed25519, one to ten. Never a private key.`}
        footer={
          editable ? (
            <Button
              type="submit"
              variant={removing ? "secondary" : "primary"}
              disabled={saving || warning !== undefined || (removing && current === "none")}
              aria-busy={saving}
            >
              {removing ? "Remove its keys" : "Save keys"}
            </Button>
          ) : null
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:clients</code>, which changing its keys needs.
          </Notice>
        ) : null}
        <ChangedMeanwhileNotice state={state} />
        {jwks !== null ? <KeyTable jwks={jwks} state={state} /> : null}
        {jwksUri !== null ? (
          <dl className="cl-facts">
            <dt>Read from</dt>
            <dd className="cl-mono">{jwksUri}</dd>
          </dl>
        ) : null}
        {jwks === null && jwksUri === null && !editable ? (
          <p className="cl-text cl-muted">None: it signs nothing.</p>
        ) : null}
        {editable ? (
          <>
            <fieldset className="cl-options" disabled={saving}>
              <legend className="cl-field-label">Where they are</legend>
              {SOURCES.map((option) => (
                <label key={option.value} className="cl-option">
                  <input
                    type="radio"
                    name="source"
                    value={option.value}
                    checked={source === option.value}
                    onChange={() => set("source", option.value)}
                  />
                  <span className="cl-toggle-text">
                    <span className="cl-field-label">{option.label}</span>
                    <span className="cl-field-help">{option.help}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {/* Clavia refuses to take the keys of an application that must sign, and says so there. */}
            {fieldError(state, "require_signed_request_object") !== undefined ? (
              <p role="alert" className="cl-field-error">
                {fieldError(state, "require_signed_request_object")}
              </p>
            ) : null}
            {source === "keys" ? (
              <Field
                label={jwks === null ? "Its keys" : "Replace its keys"}
                help="A JWK Set, or one key. What you paste replaces the set saved before."
                error={warning ?? fieldError(state, "jwks")}
              >
                <textarea
                  className="cl-textarea cl-input-mono"
                  name="jwks"
                  rows={6}
                  value={pasted}
                  disabled={saving}
                  onChange={(event) => set("pasted", event.target.value)}
                  placeholder='{"keys": [{"kty": "EC", "crv": "P-256", "kid": "…", "x": "…", "y": "…"}]}'
                  spellCheck={false}
                />
              </Field>
            ) : null}
            {source === "url" ? (
              <Field
                label="Key set URL"
                help="An https URL on a public address, serving a JWK Set of at most 64 KiB."
                error={fieldError(state, "jwks_uri")}
              >
                <input
                  className="cl-input cl-input-mono"
                  name="jwks_uri"
                  type="url"
                  disabled={saving}
                  value={url}
                  onChange={(event) => set("url", event.target.value)}
                  placeholder="https://app.example.com/.well-known/jwks.json"
                />
              </Field>
            ) : null}
            {removing && requireSigned ? (
              <p className="cl-field-error">
                It must sign its requests: stop requiring that below before removing its keys.
              </p>
            ) : null}
          </>
        ) : null}
      </Card>
      <ConsequenceDialog
        open={confirming}
        title={`Remove ${name}'s keys?`}
        steps={[
          "Clavia forgets its public keys, registered or at a URL.",
          `A request object ${name} signs is refused from now on: Clavia has nothing to verify it with.`,
        ]}
        stops={`Every signed request of ${name}, at /oauth2/par and /oauth2/authorize.`}
        keeps="Its unsigned requests, its sessions and its tokens. Register its keys again to undo."
        requirement="Needs update:clients: you hold it."
        confirmLabel="Remove its keys"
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

/** The keys as Clavia keeps them, each with the refusal Clavia gave it, if any. */
function KeyTable({ jwks, state }: { jwks: ClientJwks; state: ActionState }) {
  return (
    <div className="cl-table-wrap">
      <table className="cl-table">
        <thead>
          <tr>
            <th scope="col">Key ID</th>
            <th scope="col">Type</th>
            <th scope="col">Algorithm</th>
            <th scope="col">Use</th>
          </tr>
        </thead>
        <tbody>
          {jwks.keys.map((key, index) => (
            <tr key={key.kid ?? index}>
              <td>
                {key.kid !== undefined ? (
                  <span className="cl-mono">{key.kid}</span>
                ) : (
                  <span className="cl-muted">None</span>
                )}
                {fieldError(state, `jwks/keys/${index}`) !== undefined ? (
                  <span role="alert" className="cl-sub cl-field-error">
                    {fieldError(state, `jwks/keys/${index}`)}
                  </span>
                ) : null}
              </td>
              <td>{keyType(key)}</td>
              <td>{key.alg ?? <span className="cl-muted">Any it suits</span>}</td>
              <td>{key.use === "sig" ? "Signing" : <span className="cl-muted">Unstated</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
