"use client";

import { useEffect, useMemo, useState } from "react";

import { Button, buttonClass, Card, Field, Notice } from "@/components/clavia";
import {
  authorizationParameters,
  authorizationUrl,
  draftProblems,
  type Provider,
  pushedRequest,
  readCallback,
  type RequestApi,
  type RequestClient,
  tokenCommand,
} from "@/core/authorization-request";
import { base64url } from "@/core/jwt-builder";

import { CopyValue } from "./copy-value";

/** What the browser makes for each request: a state, a nonce, and a PKCE pair (RFC 7636 §4.1, §4.2). */
type Secrets = Readonly<{ state: string; nonce: string; verifier: string; challenge: string }>;

async function freshSecrets(): Promise<Secrets> {
  const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = random();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));

  return { state: random(), nonce: random(), verifier, challenge: base64url(new Uint8Array(digest)) };
}

/** The words of the levels Clavia advertises in `acr_values_supported`; another is shown as it is named. */
const LEVELS: Readonly<Record<string, string>> = {
  "http://schemas.openid.net/pape/policies/2007/06/multi-factor": "Two-factor",
  phr: "Phishing-resistant (a passkey)",
};

/**
 * Try a sign-in: the authorization request to Clavia for an application and an API the operator chooses, built as it
 * is filled in, in the browser; opened in a new tab; then the token request that redeems the code it brings back,
 * once the address the browser ended on is pasted and checked against the request.
 */
export function AuthorizationRequestBuilder({
  provider,
  clients,
  apis,
  initialClientId,
}: {
  provider: Provider;
  clients: readonly RequestClient[];
  /** Null when the operator may not read APIs. */
  apis: readonly RequestApi[] | null;
  /** The application chosen first, as an application's "Try a sign-in" asks (`?client=`); the first one otherwise. */
  initialClientId?: string;
}) {
  const [clientId, setClientId] = useState(
    clients.find((candidate) => candidate.clientId === initialClientId)?.clientId ?? clients[0]?.clientId ?? "",
  );
  const client = clients.find((candidate) => candidate.clientId === clientId) ?? clients[0];
  const [redirectUri, setRedirectUri] = useState(client?.redirectUris[0] ?? "");
  const [audience, setAudience] = useState("");
  const api = apis?.find((candidate) => candidate.identifier === audience) ?? null;
  const [permissions, setPermissions] = useState<readonly string[]>([]);
  const oidcScopes = provider.scopes.length > 0 ? provider.scopes : ["openid", "profile", "email"];
  const [scopes, setScopes] = useState<readonly string[]>(oidcScopes.filter((scope) => scope !== "offline_access"));
  const [prompt, setPrompt] = useState("");
  const [acrValues, setAcrValues] = useState("");
  const [loginHint, setLoginHint] = useState("");
  const [maxAge, setMaxAge] = useState("");
  const [uiLocales, setUiLocales] = useState("");
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const [callback, setCallback] = useState("");

  useEffect(() => {
    void freshSecrets().then(setSecrets);
  }, []);

  const draft = {
    clientId: client?.clientId ?? "",
    redirectUri,
    audience: api?.identifier ?? null,
    scopes: [...scopes, ...permissions.filter((permission) => api?.permissions.some((p) => p.value === permission))],
    state: secrets?.state ?? "",
    nonce: secrets?.nonce ?? "",
    codeChallenge: secrets?.challenge ?? "",
    prompt,
    acrValues,
    loginHint,
    maxAge,
    uiLocales,
  };
  const problems = draftProblems(draft);
  const parameters = authorizationParameters(draft);
  const pushed = client?.requirePar === true ? pushedRequest(provider, client, parameters) : null;
  const address = authorizationUrl(provider.authorizationEndpoint, parameters);
  const response = useMemo(
    () =>
      callback.trim() === "" || secrets === null
        ? null
        : readCallback(callback, { redirectUri, state: secrets.state, issuer: provider.issuer }),
    [callback, redirectUri, secrets, provider.issuer],
  );

  if (client === undefined) {
    return null;
  }
  const toggle = (list: readonly string[], value: string, on: boolean) =>
    on ? [...list, value] : list.filter((item) => item !== value);
  const command =
    secrets === null
      ? null
      : tokenCommand(provider, client, {
          code: response?.kind === "code" ? response.code : "<CODE>",
          redirectUri,
          verifier: secrets.verifier,
        });
  const holder =
    client.authMethod === "none"
      ? "This application is public: it proves itself with the verifier alone."
      : "Run it from a machine that holds the application’s secret: the dashboard never holds it.";

  return (
    <div className="cl-columns">
      <Card title="Request" description="Who asks, for what, and how the person signs in.">
        <div className="cl-form">
          <Field label="Application" help={<span className="cl-mono">{client.clientId}</span>}>
            <select
              className="cl-select"
              value={client.clientId}
              onChange={(event) => {
                setClientId(event.target.value);
                setRedirectUri(
                  clients.find((candidate) => candidate.clientId === event.target.value)?.redirectUris[0] ?? "",
                );
              }}
            >
              {clients.map((candidate) => (
                <option key={candidate.clientId} value={candidate.clientId}>
                  {candidate.name} — {candidate.clientId}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Redirect URI">
            <select className="cl-select" value={redirectUri} onChange={(event) => setRedirectUri(event.target.value)}>
              {client.redirectUris.map((uri) => (
                <option key={uri} value={uri}>
                  {uri}
                </option>
              ))}
            </select>
          </Field>
          <fieldset className="cl-fieldset cl-options">
            <legend className="cl-field-label">Scopes</legend>
            <div className="cl-checks">
              {oidcScopes.map((scope) => (
                <label key={scope}>
                  <input
                    type="checkbox"
                    checked={scopes.includes(scope)}
                    onChange={(event) => setScopes(toggle(scopes, scope, event.target.checked))}
                  />
                  <span className="cl-mono">{scope}</span>
                </label>
              ))}
            </div>
            {problems.scopes === undefined ? null : <span className="cl-field-error">{problems.scopes}</span>}
          </fieldset>
          {apis === null ? (
            <p className="cl-field-help">
              Choosing an API needs <code className="cl-word">read:resource_servers</code>, which your roles do not
              grant.
            </p>
          ) : (
            <>
              <Field label="API" help={api === null ? undefined : <span className="cl-mono">{api.identifier}</span>}>
                <select
                  className="cl-select"
                  value={audience}
                  onChange={(event) => {
                    setAudience(event.target.value);
                    setPermissions([]);
                  }}
                >
                  <option value="">None: sign-in only</option>
                  {apis.map((candidate) => (
                    <option key={candidate.identifier} value={candidate.identifier}>
                      {candidate.name} — {candidate.identifier}
                    </option>
                  ))}
                </select>
              </Field>
              {api === null ? null : (
                <fieldset className="cl-fieldset cl-options">
                  <legend className="cl-field-label">Permissions</legend>
                  {api.permissions.length === 0 ? (
                    <p className="cl-field-help">This API defines no permissions.</p>
                  ) : (
                    <div className="cl-checks">
                      {api.permissions.map((permission) => (
                        <label key={permission.value} title={permission.description || undefined}>
                          <input
                            type="checkbox"
                            checked={permissions.includes(permission.value)}
                            onChange={(event) =>
                              setPermissions(toggle(permissions, permission.value, event.target.checked))
                            }
                          />
                          <span className="cl-mono">{permission.value}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </fieldset>
              )}
            </>
          )}
          <div className="cl-row">
            <Field label="Prompt" error={problems.prompt}>
              <select className="cl-select" value={prompt} onChange={(event) => setPrompt(event.target.value)}>
                <option value="">Default</option>
                {provider.prompts.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sign-in strength">
              <select className="cl-select" value={acrValues} onChange={(event) => setAcrValues(event.target.value)}>
                <option value="">Default</option>
                {provider.acrValues.map((option) => (
                  <option key={option} value={option}>
                    {LEVELS[option] ?? option}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Login hint" optional>
              <input
                className="cl-input"
                value={loginHint}
                onChange={(event) => setLoginHint(event.target.value)}
                placeholder="someone@example.com"
                spellCheck={false}
                autoComplete="off"
              />
            </Field>
            <Field label="Max age, seconds" optional error={problems.maxAge}>
              <input
                className="cl-input"
                value={maxAge}
                onChange={(event) => setMaxAge(event.target.value)}
                inputMode="numeric"
              />
            </Field>
            {provider.uiLocales.length === 0 ? null : (
              <Field label="Language">
                <select className="cl-select" value={uiLocales} onChange={(event) => setUiLocales(event.target.value)}>
                  <option value="">The browser’s</option>
                  {provider.uiLocales.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </div>
        </div>
      </Card>

      <div className="cl-stack">
        <Card
          title="1 · Open the request"
          description={
            pushed === null
              ? "Opens the sign-in page in a new tab. Sign in as a test person."
              : "This application pushes its requests (PAR): post the first, then open the address with the request_uri Clavia answers."
          }
          footer={
            <>
              <Button onClick={() => void freshSecrets().then(setSecrets)}>New state and PKCE pair</Button>
              {pushed === null ? (
                <>
                  <CopyValue value={address} label="Copy the request" disabled={secrets === null} />
                  {secrets === null ? null : (
                    <a href={address} target="_blank" rel="noreferrer" className={buttonClass("primary")}>
                      Open in a new tab<span className="cl-sr-only"> (the sign-in page)</span>
                    </a>
                  )}
                </>
              ) : null}
            </>
          }
        >
          {secrets === null ? (
            <span className="cl-skeleton cl-skeleton-code" />
          ) : pushed !== null ? (
            <>
              <pre className="cl-code">{pushed.command}</pre>
              <CopyValue value={pushed.command} label="Copy the PAR request" />
              <pre className="cl-code">{pushed.url}</pre>
              <CopyValue value={pushed.url} label="Copy the authorization address" />
            </>
          ) : (
            <pre className="cl-code">{address}</pre>
          )}
          {secrets === null ? null : (
            <dl className="cl-facts cl-token-facts">
              <dt className="cl-mono">state</dt>
              <dd className="cl-mono">{secrets.state}</dd>
              <dt className="cl-mono">code_verifier</dt>
              <dd className="cl-mono">{secrets.verifier}</dd>
            </dl>
          )}
        </Card>

        <Card
          title="2 · Redeem the code"
          description="Paste the address the browser ended on."
          footer={command === null ? undefined : <CopyValue value={command} label="Copy the token request" />}
        >
          <Field
            label="Callback URL"
            error={response?.kind === "invalid" ? response.reason : undefined}
            help="The code works once, for a minute or so."
          >
            <input
              className="cl-input cl-input-mono"
              value={callback}
              onChange={(event) => setCallback(event.target.value)}
              placeholder={`${redirectUri}?code=…&state=…&iss=…`}
              spellCheck={false}
              autoComplete="off"
            />
          </Field>
          <div aria-live="polite" className="cl-stack">
            {response?.kind === "error" ? (
              <Notice tone="danger" title={`Clavia refused: ${response.error}`}>
                {response.description ?? undefined}
              </Notice>
            ) : null}
            {response?.kind === "code" && response.problems.length > 0 ? (
              <Notice tone="attention" title="This response does not match the request">
                <ul className="cl-problems">
                  {response.problems.map((problem) => (
                    <li key={problem}>{problem}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}
            {response?.kind === "code" && response.problems.length === 0 ? (
              <Notice tone="ok" title="The response matches the request">
                Same state, same issuer. {holder}
              </Notice>
            ) : null}
            {response === null ? <p className="cl-field-help">{holder}</p> : null}
          </div>
          {command === null ? null : <pre className="cl-code">{command}</pre>}
          {client.dpop ? (
            <p className="cl-field-help">
              This application’s tokens are bound to a key: the request needs a DPoP proof (RFC 9449).
            </p>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
