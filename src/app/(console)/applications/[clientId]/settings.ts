import { keepEdits } from "@/core/drafts";
import type { AuthMethod, Client, GrantType, MfaPolicy, OrganizationUsage } from "@/core/management/schemas";
import { MFA_POLICIES } from "@/core/mfa-policy";

import { GRANTS } from "../kinds";

/**
 * The rules of an application's Settings tab, apart from React so they are tested on their own: what the form holds,
 * which of its fields count as changes, what the change bar says of them, and which changes ask first because they
 * can stop an application already live from working (tightening DPoP, PAR, the sign-in strength or how it names an
 * organization), with what they break.
 */

/** The form as the operator edits it: lists as the text of their textareas, one URL a line. */
export type SettingsDraft = {
  name: string;
  token_endpoint_auth_method: AuthMethod;
  redirect_uris: string;
  post_logout_redirect_uris: string;
  grant_types: GrantType[];
  backchannel_logout_uri: string;
  backchannel_logout_session_required: boolean;
  require_pkce: boolean;
  mfa_policy: MfaPolicy;
  dpop_bound_access_tokens: boolean;
  require_pushed_authorization_requests: boolean;
  organization_usage: OrganizationUsage;
};

export type SettingName = keyof SettingsDraft;

/** What the Management API takes for each setting, the form's text read as Clavia reads it. */
type SettingValues = {
  name: string;
  token_endpoint_auth_method: AuthMethod;
  redirect_uris: string[];
  post_logout_redirect_uris: string[];
  grant_types: GrantType[];
  backchannel_logout_uri: string | null;
  backchannel_logout_session_required: boolean;
  require_pkce: boolean;
  mfa_policy: MfaPolicy;
  dpop_bound_access_tokens: boolean;
  require_pushed_authorization_requests: boolean;
  organization_usage: OrganizationUsage;
};

/** The settings of the page, in the order the page shows them. */
export const SETTINGS = [
  "name",
  "redirect_uris",
  "grant_types",
  "token_endpoint_auth_method",
  "mfa_policy",
  "require_pkce",
  "dpop_bound_access_tokens",
  "require_pushed_authorization_requests",
  "organization_usage",
  "post_logout_redirect_uris",
  "backchannel_logout_uri",
  "backchannel_logout_session_required",
] as const satisfies readonly SettingName[];

export const SETTING_LABELS: Readonly<Record<SettingName, string>> = {
  name: "Name",
  token_endpoint_auth_method: "Client authentication",
  redirect_uris: "Redirect URIs",
  post_logout_redirect_uris: "Sign-out redirect URIs",
  grant_types: "Grants",
  backchannel_logout_uri: "Back-channel logout URI",
  backchannel_logout_session_required: "Needs the session ID",
  require_pkce: "Require PKCE",
  mfa_policy: "Sign-in strength",
  dpop_bound_access_tokens: "Require DPoP",
  require_pushed_authorization_requests: "Require PAR",
  organization_usage: "Organizations",
};

/** How the change bar names a sign-in strength, after "Sign-in strength:". */
const STRENGTH_WORDS: Readonly<Record<MfaPolicy, string>> = {
  optional: "any sign-in",
  required: "a second factor",
  phishing_resistant: "a passkey",
};

/** How the change bar names how requests name an organization, after "Organizations:". */
const ORGANIZATION_WORDS: Readonly<Record<OrganizationUsage, string>> = {
  deny: "never named",
  allow: "may be named",
  require: "always named",
};

/** From the loosest to the strictest: `allow` refuses nothing, `deny` refuses requests naming one, `require` asks. */
const ORGANIZATION_USAGES: readonly OrganizationUsage[] = ["allow", "deny", "require"];

const AUTH_METHOD_WORDS: Readonly<Partial<Record<AuthMethod, string>>> = {
  client_secret_basic: "Authorization header",
  client_secret_post: "form body",
};

/** The form as it starts: the application as Clavia keeps it. */
export function draftOf(client: Client): SettingsDraft {
  return {
    name: client.name,
    token_endpoint_auth_method: client.token_endpoint_auth_method,
    redirect_uris: client.redirect_uris.join("\n"),
    post_logout_redirect_uris: client.post_logout_redirect_uris.join("\n"),
    grant_types: GRANTS.filter((grant) => client.grant_types.includes(grant)),
    backchannel_logout_uri: client.backchannel_logout_uri ?? "",
    backchannel_logout_session_required: client.backchannel_logout_session_required,
    require_pkce: client.require_pkce,
    mfa_policy: client.mfa_policy,
    dpop_bound_access_tokens: client.dpop_bound_access_tokens,
    require_pushed_authorization_requests: client.require_pushed_authorization_requests,
    organization_usage: client.organization_usage,
  };
}

/**
 * The operator's draft, started from `base`, over a newer copy of the application (`theirs`), after Clavia refused
 * the save because the application changed meanwhile: each setting they changed keeps what they left in it, read as
 * Clavia would read it, and the others show the application as it is now.
 */
export function keptOver(base: SettingsDraft, mine: SettingsDraft, theirs: SettingsDraft): SettingsDraft {
  return keepEdits(base, mine, theirs, valuesOf);
}

/** One URL a line, blank lines and the spaces around each dropped. */
export function linesOf(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

function valuesOf(draft: SettingsDraft): SettingValues {
  const backchannel = draft.backchannel_logout_uri.trim();

  return {
    ...draft,
    name: draft.name.trim(),
    redirect_uris: linesOf(draft.redirect_uris),
    post_logout_redirect_uris: linesOf(draft.post_logout_redirect_uris),
    grant_types: GRANTS.filter((grant) => draft.grant_types.includes(grant)),
    backchannel_logout_uri: backchannel === "" ? null : backchannel,
  };
}

/** What the page knows of the application beside its settings. */
export type SettingsContext = Readonly<{
  /** Whether it keeps a secret: only such an application chooses how it presents it, or may go without PKCE. */
  confidential: boolean;
  /** Whether it is the dashboard's own application, which sends no DPoP proofs: its DPoP switch is never changed. */
  dashboard: boolean;
}>;

const signsPeopleIn = (draft: SettingsDraft) => draft.grant_types.includes("authorization_code");

/**
 * Whether a setting is in play for the form as it is now, shown and changeable: what only an application signing people
 * in through the browser uses is shown while it holds the code grant (or still has a value to clear), and the
 * dashboard's own DPoP switch never changes. A setting out of play is never a change, whatever was typed in it before.
 */
export function isInPlay(
  setting: SettingName,
  client: Client,
  draft: SettingsDraft,
  context: SettingsContext,
): boolean {
  switch (setting) {
    case "token_endpoint_auth_method":
      return context.confidential;
    case "redirect_uris":
      return signsPeopleIn(draft) || client.redirect_uris.length > 0;
    case "mfa_policy":
      return (
        signsPeopleIn(draft) ||
        draft.grant_types.includes("urn:ietf:params:oauth:grant-type:device_code") ||
        client.mfa_policy !== "optional"
      );
    case "require_pkce":
      return context.confidential && signsPeopleIn(draft);
    case "require_pushed_authorization_requests":
      return signsPeopleIn(draft);
    case "organization_usage":
      return (
        signsPeopleIn(draft) ||
        draft.grant_types.includes("urn:ietf:params:oauth:grant-type:device_code") ||
        client.organization_usage !== "deny"
      );
    case "post_logout_redirect_uris":
    case "backchannel_logout_uri":
    case "backchannel_logout_session_required":
      return signsPeopleIn(draft) || hasSignOut(client);
    case "dpop_bound_access_tokens":
      return !context.dashboard;
    default:
      return true;
  }
}

/** Whether the application is told of sign-outs, or sends people somewhere after one: the Sign-out card stays. */
export function hasSignOut(client: Client): boolean {
  return client.post_logout_redirect_uris.length > 0 || client.backchannel_logout_uri !== null;
}

export type Change = Readonly<{ setting: SettingName; label: string; description: string }>;

/** The settings the form changes from what Clavia keeps, in the page's order, each described for the change bar. */
export function changesOf(client: Client, draft: SettingsDraft, context: SettingsContext): Change[] {
  const before = valuesOf(draftOf(client));
  const after = valuesOf(draft);

  return SETTINGS.filter(
    (setting) => isInPlay(setting, client, draft, context) && !same(before[setting], after[setting]),
  ).map((setting) => ({
    setting,
    label: SETTING_LABELS[setting],
    description: describe(setting, before, after),
  }));
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function describe(setting: SettingName, before: SettingValues, after: SettingValues): string {
  const label = SETTING_LABELS[setting];
  switch (setting) {
    case "mfa_policy":
      return `${label}: ${STRENGTH_WORDS[before.mfa_policy]} → ${STRENGTH_WORDS[after.mfa_policy]}`;
    case "organization_usage":
      return `${label}: ${ORGANIZATION_WORDS[before.organization_usage]} → ${ORGANIZATION_WORDS[after.organization_usage]}`;
    case "token_endpoint_auth_method":
      return `${label}: ${AUTH_METHOD_WORDS[before.token_endpoint_auth_method] ?? before.token_endpoint_auth_method} → ${
        AUTH_METHOD_WORDS[after.token_endpoint_auth_method] ?? after.token_endpoint_auth_method
      }`;
    case "require_pkce":
    case "dpop_bound_access_tokens":
    case "require_pushed_authorization_requests":
    case "backchannel_logout_session_required":
      return `${label} turned ${after[setting] ? "on" : "off"}`;
    default:
      return `${label} changed`;
  }
}

/** What saving sends: only the settings that changed, as the Management API takes them (a PATCH). */
export function patchOf(draft: SettingsDraft, changes: readonly Change[]): Partial<SettingValues> {
  const values = valuesOf(draft);

  return Object.fromEntries(changes.map(({ setting }) => [setting, values[setting]])) as Partial<SettingValues>;
}

/**
 * What a change that can break a live application does: `summary` for the change bar, then the confirmation's step,
 * what stops working and what keeps working. Only tightening asks: requiring DPoP or PAR, or a stronger sign-in, refuses
 * an application not ready for it. Loosening breaks nothing that works, is undone as easily and is in the audit trail,
 * so it saves at once like any other change: asking for it too would teach operators to click through the dialog that
 * matters.
 */
export type Consequence = Readonly<{
  setting: SettingName;
  summary: string;
  step: string;
  stops: string;
  keeps: string;
}>;

const STRENGTH = (policy: MfaPolicy) => MFA_POLICIES.indexOf(policy);

export function consequencesOf(client: Client, draft: SettingsDraft, changes: readonly Change[]): Consequence[] {
  const name = draft.name.trim() || client.name;
  const values = valuesOf(draft);

  return changes.flatMap(({ setting }): Consequence[] => {
    switch (setting) {
      case "dpop_bound_access_tokens":
        return values.dpop_bound_access_tokens ? [dpopOn(name)] : [];
      case "require_pushed_authorization_requests":
        return values.require_pushed_authorization_requests ? [parOn(name)] : [];
      case "mfa_policy":
        return STRENGTH(values.mfa_policy) > STRENGTH(client.mfa_policy) ? [stronger(name, values.mfa_policy)] : [];
      case "organization_usage":
        return organizationConsequence(name, client.organization_usage, values.organization_usage);
      default:
        return [];
    }
  });
}

function dpopOn(name: string): Consequence {
  return {
    setting: "dpop_bound_access_tokens",
    summary: `${name} must send a DPoP proof with every token request. If it does not yet, its token requests are refused as soon as you save.`,
    step: `Every token request from ${name} must carry a DPoP proof (RFC 9449), and each token it gets is bound to the key that signed the proof.`,
    stops: `Token requests from ${name} without a DPoP proof, from its next one: they are refused.`,
    keeps: "The tokens it holds now, until they expire.",
  };
}

function parOn(name: string): Consequence {
  return {
    setting: "require_pushed_authorization_requests",
    summary: `${name} must push every authorization request first. A sign-in it starts any other way is refused as soon as you save.`,
    step: `${name} must push each authorization request to /oauth2/par, then send the browser to /oauth2/authorize with the request_uri it gets back (RFC 9126).`,
    stops: `Sign-ins ${name} starts with its parameters in the address: they are refused (invalid_request).`,
    keeps: "People already signed in, and the tokens it holds.",
  };
}

function stronger(name: string, policy: MfaPolicy): Consequence {
  const passkey = policy === "phishing_resistant";

  return {
    setting: "mfa_policy",
    summary: passkey
      ? `Everyone signing in through ${name} must use a passkey from their next sign-in. Whoever cannot is refused.`
      : `Everyone signing in through ${name} must give a second factor from their next sign-in. Whoever cannot is refused.`,
    step: passkey
      ? `Everyone who signs in through ${name} must use a passkey: someone signed in another way is asked for theirs, someone without one makes one on the way, and a recovery code never stands in for it.`
      : `Everyone who signs in through ${name} must give a second factor: someone signed in with one is asked for another, and someone with none sets one up on the way if their address is confirmed.`,
    stops: passkey
      ? `Sign-ins through ${name} without a passkey, and every sign-in through it while passkeys are turned off on the server.`
      : `Sign-ins through ${name} by people who cannot give a second factor, such as someone whose address is not confirmed and who has none.`,
    keeps: "The refresh tokens it holds now, and the sessions they came from.",
  };
}

/**
 * Narrowing how requests name an organization refuses requests that worked: `deny` refuses those naming one, `require`
 * those of a device naming none, and asks everyone else to choose. Allowing one refuses nothing.
 */
function organizationConsequence(name: string, before: OrganizationUsage, after: OrganizationUsage): Consequence[] {
  if (ORGANIZATION_USAGES.indexOf(after) <= ORGANIZATION_USAGES.indexOf(before) && after !== "deny") return [];
  if (after === "deny") {
    return before === "deny"
      ? []
      : [
          {
            setting: "organization_usage",
            summary: `A request from ${name} naming an organization is refused as soon as you save.`,
            step: `${name}'s requests name no organization from then on: one that does is refused (invalid_request).`,
            stops: `Sign-ins and device requests from ${name} naming an organization.`,
            keeps: "Its sign-ins and device requests that name no organization.",
          },
        ];
  }

  return [
    {
      setting: "organization_usage",
      summary: `Every request from ${name} must be for an organization from then on: people who sign in choose one, and a device naming none is refused.`,
      step: `Each request from ${name} is for an organization: one naming none sends the person to choose among theirs after signing in, and a device request naming none is refused. Someone who belongs to none cannot sign in.`,
      stops: `Sign-ins through ${name} by people who belong to no organization, and its device requests naming none.`,
      keeps: "Sign-ins through it by people who belong to an organization, which they choose.",
    },
  ];
}

/** What the change bar says: how many changes, the one by name, and what saving does. */
export function changeBarText(
  changes: readonly Change[],
  consequences: readonly Consequence[],
  name: string,
): { title: string; body: string; saveLabel: string } {
  const count = changes.length;
  const title = count === 1 ? `1 unsaved change: ${changes[0]?.description ?? ""}` : `${count} unsaved changes`;
  const asks = consequences.length > 0;
  const body =
    consequences.length === 0
      ? count === 1
        ? "It applies from the next sign-in or token request."
        : "Saved together, they apply from the next sign-in or token request."
      : consequences.length === 1
        ? `${consequences[0]?.summary ?? ""} Saving asks you first.`
        : `${listed(consequences.map(({ setting }) => SETTING_LABELS[setting]))} can stop ${name} working if it is not ready for them. Saving asks you first.`;
  const saveLabel = `${count === 1 ? "Save change" : `Save ${count} changes`}${asks ? "…" : ""}`;

  return { title, body, saveLabel };
}

/** "A", "A and B", "A, B and C". */
function listed(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}
