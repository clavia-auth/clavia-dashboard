"use client";

import { ExternalLinkIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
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

/** Radix's Select takes no empty value: this one stands for "none". */
const NONE = "-";

/** What the browser makes for each request: a state, a nonce, and a PKCE pair (RFC 7636 §4.1, §4.2). */
type Secrets = Readonly<{ state: string; nonce: string; verifier: string; challenge: string }>;

async function freshSecrets(): Promise<Secrets> {
  const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = random();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));

  return { state: random(), nonce: random(), verifier, challenge: base64url(new Uint8Array(digest)) };
}

/**
 * The authorization request to Clavia for an application and an API the operator chooses, built as it is filled
 * in, in the browser; then the token request that redeems the code it brings back.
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
  const id = useId();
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

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Request</CardTitle>
          <CardDescription>Who asks, for what, and how the person signs in.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${id}-client`}>Application</FieldLabel>
                <Select
                  value={client.clientId}
                  onValueChange={(value) => {
                    setClientId(value);
                    setRedirectUri(clients.find((candidate) => candidate.clientId === value)?.redirectUris[0] ?? "");
                  }}
                >
                  <SelectTrigger id={`${id}-client`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {clients.map((candidate) => (
                      <SelectItem key={candidate.clientId} value={candidate.clientId}>
                        {candidate.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription className="font-mono text-xs break-all">{client.clientId}</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${id}-redirect`}>Redirect URI</FieldLabel>
                <Select value={redirectUri} onValueChange={setRedirectUri}>
                  <SelectTrigger id={`${id}-redirect`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {client.redirectUris.map((uri) => (
                      <SelectItem key={uri} value={uri}>
                        {uri}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <FieldSet>
              <FieldLegend variant="label">OpenID Connect scopes</FieldLegend>
              <div className="flex flex-wrap gap-x-6 gap-y-3">
                {oidcScopes.map((scope) => (
                  <Field key={scope} orientation="horizontal" className="w-auto">
                    <Checkbox
                      id={`${id}-scope-${scope}`}
                      checked={scopes.includes(scope)}
                      onCheckedChange={(checked) => setScopes(toggle(scopes, scope, checked === true))}
                    />
                    <FieldLabel htmlFor={`${id}-scope-${scope}`} className="font-mono text-xs font-normal">
                      {scope}
                    </FieldLabel>
                  </Field>
                ))}
              </div>
              {problems.scopes === undefined ? null : <FieldError>{problems.scopes}</FieldError>}
            </FieldSet>

            {apis === null ? (
              <FieldDescription>
                Choosing an API needs read:resource_servers, which your roles do not grant.
              </FieldDescription>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor={`${id}-api`}>API (audience)</FieldLabel>
                  <Select
                    value={audience === "" ? NONE : audience}
                    onValueChange={(value) => {
                      setAudience(value === NONE ? "" : value);
                      setPermissions([]);
                    }}
                  >
                    <SelectTrigger id={`${id}-api`} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>None: signing in only</SelectItem>
                      {apis.map((candidate) => (
                        <SelectItem key={candidate.identifier} value={candidate.identifier}>
                          {candidate.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {api === null ? null : (
                    <FieldDescription className="font-mono text-xs break-all">{api.identifier}</FieldDescription>
                  )}
                </Field>
                {api === null ? null : (
                  <FieldSet>
                    <FieldLegend variant="label">Permissions</FieldLegend>
                    {api.permissions.length === 0 ? (
                      <FieldDescription>This API defines no permissions.</FieldDescription>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {api.permissions.map((permission) => (
                          <Field key={permission.value} orientation="horizontal">
                            <Checkbox
                              id={`${id}-permission-${permission.value}`}
                              checked={permissions.includes(permission.value)}
                              onCheckedChange={(checked) =>
                                setPermissions(toggle(permissions, permission.value, checked === true))
                              }
                            />
                            <FieldLabel htmlFor={`${id}-permission-${permission.value}`} className="font-normal">
                              <span className="font-mono text-xs">{permission.value}</span>
                              {permission.description === "" ? null : (
                                <span className="text-muted-foreground"> {permission.description}</span>
                              )}
                            </FieldLabel>
                          </Field>
                        ))}
                      </div>
                    )}
                  </FieldSet>
                )}
              </>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Choice
                id={`${id}-prompt`}
                label="Prompt"
                value={prompt}
                onChange={setPrompt}
                options={provider.prompts}
                empty="Clavia decides"
                error={problems.prompt}
              />
              <Choice
                id={`${id}-acr`}
                label="Sign-in strength (acr_values)"
                value={acrValues}
                onChange={setAcrValues}
                options={provider.acrValues}
                empty="What the application asks"
                labels={{
                  phr: "A passkey (phr)",
                  "http://schemas.openid.net/pape/policies/2007/06/multi-factor": "A second factor (PAPE multi-factor)",
                }}
              />
              <Field>
                <FieldLabel htmlFor={`${id}-hint`}>Login hint</FieldLabel>
                <Input
                  id={`${id}-hint`}
                  value={loginHint}
                  onChange={(event) => setLoginHint(event.target.value)}
                  placeholder="someone@example.com"
                  spellCheck={false}
                  autoComplete="off"
                />
              </Field>
              <Field data-invalid={problems.maxAge === undefined ? undefined : true}>
                <FieldLabel htmlFor={`${id}-max-age`}>Max age, seconds</FieldLabel>
                <Input
                  id={`${id}-max-age`}
                  value={maxAge}
                  onChange={(event) => setMaxAge(event.target.value)}
                  inputMode="numeric"
                  aria-invalid={problems.maxAge === undefined ? undefined : true}
                />
                {problems.maxAge === undefined ? null : <FieldError>{problems.maxAge}</FieldError>}
              </Field>
              {provider.uiLocales.length === 0 ? null : (
                <Choice
                  id={`${id}-locales`}
                  label="Language (ui_locales)"
                  value={uiLocales}
                  onChange={setUiLocales}
                  options={provider.uiLocales}
                  empty="The browser’s"
                />
              )}
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <div className="flex min-w-0 flex-col gap-6">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{pushed === null ? "Authorization address" : "Pushed request"}</CardTitle>
            <CardDescription>
              {pushed === null
                ? "Open it to sign in as this application would send you."
                : "This application pushes its requests (PAR): post this, then open the address with the request_uri Clavia answers."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {secrets === null ? (
              <Skeleton className="h-24 w-full" />
            ) : pushed !== null ? (
              <>
                <Command value={pushed.command} label="Copy the PAR request" />
                <Command value={pushed.url} label="Copy the authorization address" />
              </>
            ) : (
              <>
                <Command value={address} label="Copy the authorization address" />
                <Button asChild variant="outline" className="self-start">
                  <a href={address} target="_blank" rel="noreferrer">
                    <ExternalLinkIcon aria-hidden />
                    Open in a new tab
                  </a>
                </Button>
              </>
            )}
            {secrets === null ? null : (
              <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[8rem_minmax(0,1fr)]">
                <dt className="text-muted-foreground">state</dt>
                <dd className="font-mono break-all">{secrets.state}</dd>
                <dt className="text-muted-foreground">code_verifier</dt>
                <dd className="font-mono break-all">{secrets.verifier}</dd>
              </dl>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => void freshSecrets().then(setSecrets)}
            >
              <RefreshCwIcon aria-hidden />
              New state, nonce and PKCE pair
            </Button>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              <FieldLabel htmlFor={`${id}-callback`}>Redeem the code</FieldLabel>
            </CardTitle>
            <CardDescription>
              Paste the address the browser came back to: its code goes into the token request, with the verifier.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Textarea
              id={`${id}-callback`}
              value={callback}
              onChange={(event) => setCallback(event.target.value)}
              placeholder={`${redirectUri}?code=…&state=…&iss=…`}
              rows={3}
              className="font-mono text-xs break-all"
              spellCheck={false}
            />
            <div aria-live="polite" className="flex flex-col gap-4">
              {response?.kind === "invalid" ? <FieldError>{response.reason}</FieldError> : null}
              {response?.kind === "error" ? (
                <Alert variant="destructive">
                  <TriangleAlertIcon aria-hidden />
                  <AlertTitle>Clavia refused: {response.error}</AlertTitle>
                  {response.description === null ? null : <AlertDescription>{response.description}</AlertDescription>}
                </Alert>
              ) : null}
              {response?.kind === "code" && response.problems.length > 0 ? (
                <Alert>
                  <TriangleAlertIcon aria-hidden />
                  <AlertTitle>This response does not match the request</AlertTitle>
                  <AlertDescription>
                    <ul className="list-disc pl-4">
                      {response.problems.map((problem) => (
                        <li key={problem}>{problem}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              ) : null}
            </div>
            {secrets === null ? null : (
              <Command
                value={tokenCommand(provider, client, {
                  code: response?.kind === "code" ? response.code : "<CODE>",
                  redirectUri,
                  verifier: secrets.verifier,
                })}
                label="Copy the token request"
              />
            )}
            <FieldDescription>
              The code works once, for a minute or so.{" "}
              {client.authMethod === "none"
                ? "This application is public: it proves itself with the verifier alone."
                : "Replace <CLIENT_SECRET> with the application’s secret, which the dashboard never holds."}
              {client.dpop ? " Its tokens are bound to a key: the request needs a DPoP proof (RFC 9449)." : ""}
            </FieldDescription>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/** A select over what Clavia advertises, with an entry for leaving the parameter out. */
function Choice({
  id,
  label,
  value,
  onChange,
  options,
  empty,
  labels = {},
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
  empty: string;
  labels?: Readonly<Record<string, string>>;
  error?: string;
}) {
  return (
    <Field data-invalid={error === undefined ? undefined : true}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value === "" ? NONE : value} onValueChange={(next) => onChange(next === NONE ? "" : next)}>
        <SelectTrigger id={id} className="w-full" aria-invalid={error === undefined ? undefined : true}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{empty}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option} value={option}>
              {labels[option] ?? option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error === undefined ? null : <FieldError>{error}</FieldError>}
    </Field>
  );
}

/** A command or an address, wrapped anywhere, with a copy button. */
function Command({ value, label }: { value: string; label: string }) {
  return (
    <div className="relative rounded-lg bg-muted/50 p-3 pr-10">
      <code className="block font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">{value}</code>
      <div className="absolute top-2 right-2">
        <CopyButton value={value} label={label} />
      </div>
    </div>
  );
}
