/**
 * An authorization request to Clavia, built from an application and an API the operator chooses (RFC 6749 §4.1.1,
 * OpenID Connect Core §3.1.2.1, PKCE as RFC 7636 §4, the API named in `audience`), the pushed request some
 * applications require (RFC 9126 §2.1), the response the browser comes back with (RFC 9207), and the token
 * request that redeems its code (RFC 6749 §4.1.3). Pure: the random values and the PKCE challenge are made by the
 * caller, in the browser, and a client secret is never known here, only named by a placeholder.
 */

import type { ProviderMetadata } from "./endpoints";
import type { Client, ResourceServer } from "./management/schemas";

/** What the request needs of an application. */
export type RequestClient = Readonly<{
  clientId: string;
  name: string;
  authMethod: Client["token_endpoint_auth_method"];
  redirectUris: readonly string[];
  requirePar: boolean;
  dpop: boolean;
}>;

/** What the request needs of an API: its identifier, the `audience`, and the permissions it may be asked for. */
export type RequestApi = Readonly<{
  identifier: string;
  name: string;
  permissions: readonly Readonly<{ value: string; description: string }>[];
}>;

/** Clavia's endpoints and what it advertises, as its discovery document states them. */
export type Provider = Readonly<{
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  parEndpoint: string | null;
  scopes: readonly string[];
  prompts: readonly string[];
  acrValues: readonly string[];
  uiLocales: readonly string[];
}>;

/** The request as the operator chose it, with the random values the browser made. */
export type RequestDraft = Readonly<{
  clientId: string;
  redirectUri: string;
  audience: string | null;
  scopes: readonly string[];
  state: string;
  nonce: string;
  codeChallenge: string;
  prompt: string;
  acrValues: string;
  loginHint: string;
  maxAge: string;
  uiLocales: string;
}>;

/** The placeholder a command shows where the application's secret goes: the dashboard never holds it. */
export const SECRET_PLACEHOLDER = "<CLIENT_SECRET>";

/** The placeholder for the `request_uri` the PAR endpoint answers with. */
export const REQUEST_URI_PLACEHOLDER = "<REQUEST_URI>";

/** The applications an authorization request can be built for: those with the code flow and a redirect URI. */
export function requestClients(clients: readonly Client[]): RequestClient[] {
  return clients
    .filter((client) => client.grant_types.includes("authorization_code") && client.redirect_uris.length > 0)
    .map((client) => ({
      clientId: client.client_id,
      name: client.name,
      authMethod: client.token_endpoint_auth_method,
      redirectUris: client.redirect_uris,
      requirePar: client.require_pushed_authorization_requests,
      dpop: client.dpop_bound_access_tokens,
    }));
}

export function requestApis(apis: readonly ResourceServer[]): RequestApi[] {
  return apis.map((api) => ({
    identifier: api.identifier,
    name: api.name,
    permissions: api.permissions.map(({ value, description }) => ({ value, description })),
  }));
}

/** Clavia as its discovery document describes it; null when the document lacks an endpoint the request needs. */
export function provider(metadata: ProviderMetadata): Provider | null {
  const text = (name: string) => (typeof metadata[name] === "string" ? metadata[name] : null);
  const texts = (name: string) => {
    const value = metadata[name];
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  };
  const issuer = text("issuer");
  const authorizationEndpoint = text("authorization_endpoint");
  const tokenEndpoint = text("token_endpoint");
  if (issuer === null || authorizationEndpoint === null || tokenEndpoint === null) {
    return null;
  }

  return {
    issuer,
    authorizationEndpoint,
    tokenEndpoint,
    parEndpoint: text("pushed_authorization_request_endpoint"),
    scopes: texts("scopes_supported"),
    prompts: texts("prompt_values_supported"),
    acrValues: texts("acr_values_supported"),
    uiLocales: texts("ui_locales_supported"),
  };
}

/** The request's parameters, in the order the specifications list them; what was left empty is left out. */
export function authorizationParameters(draft: RequestDraft): [string, string][] {
  const openid = draft.scopes.includes("openid");
  const parameters: [string, string | null][] = [
    ["response_type", "code"],
    ["client_id", draft.clientId],
    ["redirect_uri", draft.redirectUri],
    ["scope", draft.scopes.join(" ")],
    ["audience", draft.audience],
    ["state", draft.state],
    // A nonce binds an ID token to this request (OpenID Connect Core §3.1.2.1): without openid there is none.
    ["nonce", openid ? draft.nonce : null],
    ["code_challenge", draft.codeChallenge],
    ["code_challenge_method", "S256"],
    ["prompt", draft.prompt],
    ["acr_values", draft.acrValues],
    ["login_hint", draft.loginHint.trim()],
    ["max_age", draft.maxAge.trim()],
    ["ui_locales", draft.uiLocales],
  ];

  return parameters.filter((entry): entry is [string, string] => entry[1] !== null && entry[1] !== "");
}

/** What is wrong with the draft, field by field, before Clavia says it. */
export function draftProblems(draft: RequestDraft): Partial<Record<keyof RequestDraft, string>> {
  const problems: Partial<Record<keyof RequestDraft, string>> = {};
  const maxAge = draft.maxAge.trim();
  if (maxAge !== "" && !/^\d+$/.test(maxAge)) {
    problems.maxAge = "A whole number of seconds, 0 or more.";
  }
  if (draft.scopes.length === 0) {
    problems.scopes = "Ask for one scope at least.";
  }
  if (draft.prompt === "none" && draft.acrValues !== "") {
    problems.prompt = "No sign-in can raise its strength without a page: drop acr_values or prompt=none.";
  }

  return problems;
}

/** The address the browser opens: the authorization endpoint with the request in its query. */
export function authorizationUrl(endpoint: string, parameters: readonly [string, string][]): string {
  const url = new URL(endpoint);
  for (const [name, value] of parameters) {
    url.searchParams.append(name, value);
  }

  return url.href;
}

/**
 * For an application that pushes its requests: the `curl` that pushes this one, then the address the browser opens
 * with the `request_uri` it answers with (RFC 9126 §4).
 */
export function pushedRequest(
  provider: Provider,
  client: RequestClient,
  parameters: readonly [string, string][],
): Readonly<{ command: string; url: string }> | null {
  if (provider.parEndpoint === null) {
    return null;
  }
  const command = curl(provider.parEndpoint, client, parameters);
  const url = authorizationUrl(provider.authorizationEndpoint, [
    ["client_id", client.clientId],
    ["request_uri", REQUEST_URI_PLACEHOLDER],
  ]);

  return { command, url: url.replace(encodeURIComponent(REQUEST_URI_PLACEHOLDER), REQUEST_URI_PLACEHOLDER) };
}

/** The `curl` that redeems the code for tokens (RFC 6749 §4.1.3, RFC 7636 §4.5). */
export function tokenCommand(
  provider: Provider,
  client: RequestClient,
  grant: Readonly<{ code: string; redirectUri: string; verifier: string }>,
): string {
  return curl(provider.tokenEndpoint, client, [
    ["grant_type", "authorization_code"],
    ["code", grant.code],
    ["redirect_uri", grant.redirectUri],
    ["code_verifier", grant.verifier],
  ]);
}

/** What the browser came back with, read against the request that sent it there. */
export type Callback =
  | Readonly<{ kind: "code"; code: string; problems: readonly string[] }>
  | Readonly<{ kind: "error"; error: string; description: string | null }>
  | Readonly<{ kind: "invalid"; reason: string }>;

/**
 * The address the browser was sent back to, read: the code, or the error Clavia gave (RFC 6749 §4.1.2.1), and
 * what does not match the request: another redirect URI, another state (RFC 6749 §10.12), another issuer or none
 * (RFC 9207 §2.4, which Clavia supports).
 */
export function readCallback(
  address: string,
  expected: Readonly<{ redirectUri: string; state: string; issuer: string }>,
): Callback {
  const trimmed = address.trim();
  if (!URL.canParse(trimmed)) {
    return { kind: "invalid", reason: "Paste the whole address, starting with https://." };
  }
  const url = new URL(trimmed);
  const query = url.searchParams;
  const error = query.get("error");
  if (error !== null) {
    return { kind: "error", error, description: query.get("error_description") };
  }
  const code = query.get("code");
  if (code === null || code === "") {
    return { kind: "invalid", reason: "This address carries no code: it is not where Clavia sent the browser back." };
  }

  const problems: string[] = [];
  if (`${url.origin}${url.pathname}` !== expected.redirectUri.split(/[?#]/)[0]) {
    problems.push("It is not the redirect URI this request named, so the token request will be refused.");
  }
  if (query.get("state") !== expected.state) {
    problems.push("Its state is not this request’s: it answers another request, or the state was regenerated since.");
  }
  const iss = query.get("iss");
  if (iss === null) {
    problems.push("It names no issuer (iss), though Clavia always does: check where it came from.");
  } else if (iss !== expected.issuer) {
    problems.push(`It was issued by ${iss}, not by ${expected.issuer}.`);
  }

  return { kind: "code", code, problems };
}

/** A `curl` that posts `parameters` as a form to `endpoint`, the application authenticating as it was registered. */
function curl(endpoint: string, client: RequestClient, parameters: readonly [string, string][]): string {
  const lines = [`curl -X POST ${quote(endpoint)}`];
  if (client.authMethod === "client_secret_basic") {
    // RFC 6749 §2.3.1: the identifier and the secret are form-encoded before they are joined.
    lines.push(`-u ${quote(`${encodeURIComponent(client.clientId)}:${SECRET_PLACEHOLDER}`)}`);
  }
  for (const [name, value] of parameters) {
    lines.push(`--data-urlencode ${quote(`${name}=${value}`)}`);
  }
  if (client.authMethod !== "client_secret_basic" && !parameters.some(([name]) => name === "client_id")) {
    lines.push(`--data-urlencode ${quote(`client_id=${client.clientId}`)}`);
  }
  if (client.authMethod === "client_secret_post") {
    lines.push(`--data-urlencode ${quote(`client_secret=${SECRET_PLACEHOLDER}`)}`);
  }
  if (client.dpop) {
    lines.push(`-H 'DPoP: <PROOF>'`);
  }

  return lines.join(" \\\n  ");
}

/** `value` as one word for a POSIX shell: in single quotes, a quote inside closed, escaped and reopened. */
function quote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
