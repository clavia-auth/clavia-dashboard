"use client";

import { useActionState, useId, useState } from "react";
import { toast } from "sonner";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, FilePicker, Switch } from "@/components/clavia";
import { fieldError, IDLE } from "@/server/action-state";

import { createConnection } from "../actions";
import { SAML_PRESETS, samlPreset } from "./saml-presets";

export type Creatable = "database" | "oidc" | "saml";

/** The kinds an operator adds, each with the one sentence that says what it is. */
export const CREATABLE: readonly { kind: Creatable; label: string; help: string; example: [string, string] }[] = [
  {
    kind: "database",
    label: "Password pool",
    help: "Accounts that sign in with an address and a password, kept here.",
    example: ["staff", "Staff accounts"],
  },
  {
    kind: "oidc",
    label: "OpenID Connect",
    help: "Another OpenID provider signs people in: Entra ID, Auth0, Keycloak…",
    example: ["okta", "Okta"],
  },
  {
    kind: "saml",
    label: "SAML",
    help: "An identity provider sends signed assertions: Okta, Entra ID, ADFS, Google Workspace.",
    example: ["acme-entra", "Acme staff"],
  },
];

const CUSTOM = "custom";
/** The largest metadata document Clavia reads (1 MiB). */
const MAX_METADATA = 1_048_576;
/** The attribute names a SAML preset fills in. */
const ATTRIBUTES = ["subject", "email", "name", "given_name", "family_name"] as const;

/**
 * Adding a sign-in method: the kind first, as radio cards, then the fields that kind takes. A SAML provider preset
 * fills the attribute names it usually sends. Every field is kept as typed when Clavia refuses, so a refusal is fixed
 * in place; on success the action opens the new method's page.
 */
export function CreateMethodForm({ initialKind = "database" }: { initialKind?: Creatable }) {
  const id = useId();
  const [state, action, pending] = useActionState(createConnection, IDLE);
  useActionFeedback(state);
  const [kind, setKind] = useState<Creatable>(initialKind);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [values, setValues] = useState<Readonly<Record<string, string>>>({});
  const [flags, setFlags] = useState<Readonly<Record<string, boolean>>>({
    saml_sign_requests: true,
    saml_require_gcm: true,
  });
  const [presetId, setPresetId] = useState(CUSTOM);
  const chosen = CREATABLE.find((option) => option.kind === kind) ?? CREATABLE[0];
  const error = (name: string) => fieldError(state, name);

  const text = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((current) => ({ ...current, [name]: event.target.value })),
  });
  const flag = (name: string) => ({
    name,
    checked: flags[name] ?? false,
    onChange: (on: boolean) => setFlags((current) => ({ ...current, [name]: on })),
  });

  const choosePreset = (next: string) => {
    setPresetId(next);
    const preset = samlPreset(next);
    if (preset === undefined) return;
    setValues((current) => ({
      ...current,
      ...Object.fromEntries(
        ATTRIBUTES.map((attribute) => [`saml_${attribute}_attribute`, preset[`${attribute}_attribute`]]),
      ),
    }));
    setFlags((current) => ({ ...current, saml_require_gcm: !preset.cbc }));
  };

  const metadataError = error("saml/metadata_url") ?? error("saml/metadata") ?? error("saml");

  return (
    <form action={action} className="flex flex-col gap-6">
      <Card title="Kind" description="What people sign in with. It never changes once the method is added.">
        <fieldset className="cl-options">
          <legend className="cl-sr-only">Kind</legend>
          {CREATABLE.map((option) => (
            <label key={option.kind} className="cl-option">
              <input
                type="radio"
                name="strategy"
                value={option.kind}
                checked={kind === option.kind}
                aria-describedby={`${id}-${option.kind}`}
                onChange={() => setKind(option.kind)}
              />
              <span className="cl-toggle-text">
                <span className="cl-field-label">{option.label}</span>
                <span id={`${id}-${option.kind}`} className="cl-field-help">
                  {option.help}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      </Card>

      <Card
        title={kind === "saml" ? "Identity provider" : kind === "oidc" ? "OpenID provider" : "Password pool"}
        description={
          kind === "saml"
            ? "Give its metadata URL, or its metadata document."
            : kind === "oidc"
              ? "Clavia finds the provider's endpoints from its issuer."
              : "Its accounts sign in with an address and a password."
        }
      >
        <div className="cl-form">
          <div className="cl-row">
            <Field label="Name" help="In addresses and the API. It never changes." error={error("name")}>
              <input
                className="cl-input cl-input-mono"
                required
                autoComplete="off"
                spellCheck={false}
                placeholder={chosen.example[0]}
                {...text("name")}
              />
            </Field>
            <Field label="Display name" help="On the sign-in page." error={error("display_name")}>
              <input
                className="cl-input"
                required
                maxLength={100}
                autoComplete="off"
                placeholder={chosen.example[1]}
                {...text("display_name")}
              />
            </Field>
          </div>

          {kind === "database" ? (
            <>
              <Switch
                label="Open sign-up"
                help="People may create their own account here, from the sign-in page of an application that offers it."
                {...flag("allow_sign_up")}
              />
              <Switch
                label="Verified address required"
                help="An account signs in with its password only once it has followed the link it is emailed. Keep it on with open sign-up, so nobody can register someone else's address."
                {...flag("require_verified_email")}
              />
            </>
          ) : null}

          {kind === "oidc" ? (
            <>
              <Field
                label="Issuer"
                help="Clavia reads the provider's discovery document from it, over https, never at a private address."
                error={error("oidc_issuer")}
              >
                <input
                  className="cl-input cl-input-mono"
                  type="url"
                  required
                  placeholder="https://example.okta.com"
                  {...text("oidc_issuer")}
                />
              </Field>
              <div className="cl-row">
                <Field label="Client ID" help="The client ID Clavia has there." error={error("oidc_client_id")}>
                  <input className="cl-input cl-input-mono" required autoComplete="off" {...text("oidc_client_id")} />
                </Field>
                <Field label="Client secret" help="Stored encrypted." error={error("oidc_client_secret")}>
                  <input
                    className="cl-input"
                    type="password"
                    required
                    autoComplete="off"
                    {...text("oidc_client_secret")}
                  />
                </Field>
              </div>
              <Field label="Scope" optional error={error("oidc_scope")}>
                <input className="cl-input cl-input-mono" placeholder="openid email profile" {...text("oidc_scope")} />
              </Field>
            </>
          ) : null}

          {kind === "saml" ? (
            <>
              <Field label="Provider" help={samlPreset(presetId)?.note ?? "Fills in the usual attribute names below."}>
                <select
                  className="cl-select cl-narrow"
                  value={presetId}
                  onChange={(event) => choosePreset(event.target.value)}
                >
                  <option value={CUSTOM}>Another provider</option>
                  {SAML_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Metadata URL"
                optional
                help="Clavia reads it now, over https, never at a private address, and again when you refresh it. Or give the document below."
                error={metadataError}
              >
                <input
                  className="cl-input cl-input-mono"
                  type="url"
                  placeholder="https://login.example.com/federationmetadata.xml"
                  {...text("saml_metadata_url")}
                />
              </Field>
              <Field
                label="Metadata document"
                optional
                help="One identity provider, with its RSA signing certificates. A document is never refreshed: only a URL is."
              >
                <textarea
                  className="cl-textarea cl-input-mono"
                  rows={4}
                  spellCheck={false}
                  placeholder="<EntityDescriptor …>"
                  {...text("saml_metadata")}
                />
              </Field>
              <div className="cl-field">
                <FilePicker
                  id={`${id}-file`}
                  label="Upload the document…"
                  aria-describedby={`${id}-file-help`}
                  accept=".xml,application/xml,text/xml"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (file === undefined) return;
                    if (file.size > MAX_METADATA) {
                      toast.error("That file is over 1 MiB, which Clavia refuses.");
                      event.target.value = "";

                      return;
                    }
                    const document = await file.text();
                    setValues((current) => ({ ...current, saml_metadata: document }));
                  }}
                />
                <span id={`${id}-file-help`} className="cl-field-help">
                  Or take the document from a file: an XML file of at most 1 MiB, put in the field above.
                </span>
              </div>
              <Field
                label="Person's identifier attribute"
                optional
                help="The attribute that names the person. Empty uses the persistent NameID. Never the address, which can change hands."
                error={error("saml/subject_attribute")}
              >
                <input className="cl-input cl-input-mono" {...text("saml_subject_attribute")} />
              </Field>
              <div className="cl-row">
                <Field label="Email attribute" optional error={error("saml/email_attribute")}>
                  <input className="cl-input cl-input-mono" {...text("saml_email_attribute")} />
                </Field>
                <Field label="Name attribute" optional error={error("saml/name_attribute")}>
                  <input className="cl-input cl-input-mono" {...text("saml_name_attribute")} />
                </Field>
                <Field label="Given name attribute" optional error={error("saml/given_name_attribute")}>
                  <input className="cl-input cl-input-mono" {...text("saml_given_name_attribute")} />
                </Field>
                <Field label="Family name attribute" optional error={error("saml/family_name_attribute")}>
                  <input className="cl-input cl-input-mono" {...text("saml_family_name_attribute")} />
                </Field>
              </div>
              <Switch
                label="The provider verifies addresses"
                help="Only a trusted address can link to an account that already exists. Leave it off unless the provider checks that people own the address it sends: off, a new person's address is unconfirmed."
                {...flag("saml_email_trusted")}
              />
              <Switch
                label="Sign requests"
                help="Recommended. The provider can then tell the request came from here, once this server has a SAML key."
                {...flag("saml_sign_requests")}
              />
              <Switch
                label="Require encrypted assertions"
                help="Refuse a plain assertion. The provider must encrypt to this server's key."
                {...flag("saml_require_encryption")}
              />
              <Switch
                label="Require AES-GCM"
                help="Refuse an assertion encrypted with AES-CBC, which is unauthenticated. Turn it off only for a provider that encrypts with CBC, as ADFS does by default."
                {...flag("saml_require_gcm")}
              />
            </>
          ) : null}

          <Switch
            label="Domain sign-in method"
            help="Third-party applications offer it too. They offer domain sign-in methods and no others."
            {...flag("is_domain_connection")}
          />
        </div>
      </Card>

      <div className="flex flex-wrap justify-end gap-2">
        <Button href="/connections">Cancel</Button>
        <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
          Add sign-in method
        </Button>
      </div>
    </form>
  );
}
