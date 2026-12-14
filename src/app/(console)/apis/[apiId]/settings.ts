import type { AccessTokenFormat, MfaPolicy, ResourceServer } from "@/core/management/schemas";
import { MFA_POLICIES } from "@/core/mfa-policy";

/**
 * The rules of an API's Settings tab, apart from React so they are tested on their own: what the form holds, which of
 * its fields count as changes, what the change bar says of them, and which changes ask first because they can stop
 * something live (an API reading only JWTs, people without a role, unvetted applications, a weaker sign-in), with what
 * they break. As on an application's Settings tab, only tightening asks.
 */

/** The form as the operator edits it, every field as the Management API takes it. */
export type ApiSettingsDraft = {
  name: string;
  enforce_policies: boolean;
  allow_skipping_consent: boolean;
  allow_openly_registered_clients: boolean;
  access_token_format: AccessTokenFormat;
  mfa_policy: MfaPolicy;
};

export type ApiSettingName = keyof ApiSettingsDraft;

/** The settings of the page, in the order the page shows them. */
export const API_SETTINGS = [
  "name",
  "enforce_policies",
  "allow_skipping_consent",
  "allow_openly_registered_clients",
  "access_token_format",
  "mfa_policy",
] as const satisfies readonly ApiSettingName[];

export const API_SETTING_LABELS: Readonly<Record<ApiSettingName, string>> = {
  name: "Name",
  enforce_policies: "Enforce roles",
  allow_skipping_consent: "Your applications skip consent",
  allow_openly_registered_clients: "Accept unvetted applications",
  access_token_format: "Token format",
  mfa_policy: "Sign-in strength",
};

const FORMAT_WORDS: Readonly<Record<AccessTokenFormat, string>> = { jwt: "JWT", opaque: "Opaque" };

const STRENGTH_WORDS: Readonly<Record<MfaPolicy, string>> = {
  optional: "any sign-in",
  required: "a second factor",
  phishing_resistant: "a passkey",
};

/** The form as it starts: the API as Clavia keeps it. */
export function draftOf(api: ResourceServer): ApiSettingsDraft {
  return {
    name: api.name,
    enforce_policies: api.enforce_policies,
    allow_skipping_consent: api.allow_skipping_consent,
    allow_openly_registered_clients: api.allow_openly_registered_clients,
    access_token_format: api.access_token_format,
    mfa_policy: api.mfa_policy,
  };
}

/**
 * Whether a setting is the operator's to change: a system API (the Management API, the Authorization API) always
 * enforces roles, never lets consent be skipped and never accepts unvetted applications, so those are never sent.
 */
export function isEditable(setting: ApiSettingName, api: Pick<ResourceServer, "is_system">): boolean {
  return (
    !api.is_system ||
    (setting !== "enforce_policies" &&
      setting !== "allow_skipping_consent" &&
      setting !== "allow_openly_registered_clients")
  );
}

export type ApiChange = Readonly<{ setting: ApiSettingName; description: string }>;

/** The settings the form changes from what Clavia keeps, in the page's order, each described for the change bar. */
export function changesOf(api: ResourceServer, draft: ApiSettingsDraft): ApiChange[] {
  const before = draftOf(api);
  const after = { ...draft, name: draft.name.trim() };

  return API_SETTINGS.filter((setting) => isEditable(setting, api) && before[setting] !== after[setting]).map(
    (setting) => ({ setting, description: describe(setting, before, after) }),
  );
}

function describe(setting: ApiSettingName, before: ApiSettingsDraft, after: ApiSettingsDraft): string {
  const label = API_SETTING_LABELS[setting];
  switch (setting) {
    case "access_token_format":
      return `${label}: ${FORMAT_WORDS[before.access_token_format]} → ${FORMAT_WORDS[after.access_token_format]}`;
    case "mfa_policy":
      return `${label}: ${STRENGTH_WORDS[before.mfa_policy]} → ${STRENGTH_WORDS[after.mfa_policy]}`;
    case "name":
      return `${label} changed`;
    default:
      return `${label} turned ${after[setting] ? "on" : "off"}`;
  }
}

/** What saving sends: only the settings that changed (a PATCH), so the audit trail names only them. */
export function patchOf(draft: ApiSettingsDraft, changes: readonly ApiChange[]): Partial<ApiSettingsDraft> {
  const values = { ...draft, name: draft.name.trim() };

  return Object.fromEntries(changes.map(({ setting }) => [setting, values[setting]])) as Partial<ApiSettingsDraft>;
}

/**
 * What follows from a change, in the change bar: what the API must do once it is saved. A change that can stop
 * something live has `asks`, with the confirmation's step, what stops and what keeps working; the others save at once.
 */
export type ApiConsequence = Readonly<{
  setting: ApiSettingName;
  summary: string;
  asks: Readonly<{ step: string; stops: string; keeps: string }> | null;
}>;

const STRENGTH = (policy: MfaPolicy) => MFA_POLICIES.indexOf(policy);

export function consequencesOf(
  api: ResourceServer,
  draft: ApiSettingsDraft,
  changes: readonly ApiChange[],
): ApiConsequence[] {
  const name = draft.name.trim() || api.name;

  return changes.flatMap(({ setting }): ApiConsequence[] => {
    switch (setting) {
      case "access_token_format":
        return [draft.access_token_format === "opaque" ? toOpaque(name) : toJwt(name)];
      case "enforce_policies":
        return draft.enforce_policies ? [rolesEnforced(name)] : [];
      case "allow_openly_registered_clients":
        return draft.allow_openly_registered_clients ? [] : [unvettedRefused(name)];
      case "mfa_policy":
        return STRENGTH(draft.mfa_policy) > STRENGTH(api.mfa_policy) ? [stronger(name, draft.mfa_policy)] : [];
      default:
        return [];
    }
  });
}

/** JWT to opaque: an API checking tokens on its own cannot read the new ones. */
function toOpaque(name: string): ApiConsequence {
  return {
    setting: "access_token_format",
    summary: `${name} must call introspection for every token from now on. Tokens issued before keep their format until they expire.`,
    asks: {
      step: `New tokens for ${name} are opaque: it must ask Clavia what each stands for at /oauth2/introspect (RFC 7662), authenticating as an application with a grant on it.`,
      stops: `New tokens, at an API that only checks JWTs on its own: it cannot read them.`,
      keeps: "Tokens issued before, as JWTs, until they expire. Introspection answers for both.",
    },
  };
}

/** Opaque to JWT: nothing stops, since introspection answers for JWTs too, but revocation no longer reaches the API. */
function toJwt(name: string): ApiConsequence {
  return {
    setting: "access_token_format",
    summary: `${name} may check tokens itself from now on, against Clavia's published keys (RFC 9068: typ at+jwt, iss, aud, exp); introspection still answers. A token revoked keeps working wherever it is checked alone, until it expires.`,
    asks: null,
  };
}

function rolesEnforced(name: string): ApiConsequence {
  return {
    setting: "enforce_policies",
    summary: `A person's token for ${name} carries only what their roles grant there, and someone holding none of its permissions is refused.`,
    asks: {
      step: `A person's token for ${name} carries only the permissions their roles grant there; someone whose roles grant nothing there is refused at the authorization endpoint (access_denied).`,
      stops: `Sign-ins asking for ${name} by people holding none of its permissions through a role, and what their roles do not grant, from their next token.`,
      keeps: "Machine applications, which roles do not concern, and tokens issued before until their next refresh.",
    },
  };
}

function unvettedRefused(name: string): ApiConsequence {
  return {
    setting: "allow_openly_registered_clients",
    summary: `Applications that registered themselves with no access token are refused tokens for ${name}, from their next refresh.`,
    asks: {
      step: `Applications nobody vetted are refused before anyone signs in, and their refresh tokens for ${name} stop working at their next use.`,
      stops: `Tokens for ${name} to unvetted applications, from their next request or refresh.`,
      keeps: "Applications you registered, or let in with an initial access token.",
    },
  };
}

function stronger(name: string, policy: MfaPolicy): ApiConsequence {
  const passkey = policy === "phishing_resistant";

  return {
    setting: "mfa_policy",
    summary: passkey
      ? `Everyone a token for ${name} is issued to must use a passkey from their next authorization. Whoever cannot is refused.`
      : `Everyone a token for ${name} is issued to must give a second factor from their next authorization. Whoever cannot is refused.`,
    asks: {
      step: passkey
        ? `Everyone a token for ${name} is issued to must use a passkey: someone signed in another way is asked for theirs, someone without one makes one on the way, and a recovery code never stands in for it.`
        : `Everyone a token for ${name} is issued to must give a second factor: someone signed in with one is asked for another, and someone with none sets one up on the way if their address is confirmed.`,
      stops: passkey
        ? `Authorizations for ${name} without a passkey, and every one while passkeys are turned off on the server.`
        : `Authorizations for ${name} by people who cannot give a second factor.`,
      keeps: "Refresh tokens issued before, and machine applications.",
    },
  };
}

/** What the change bar says: how many changes, the one by name, and what saving does or asks. */
export function changeBarText(
  changes: readonly ApiChange[],
  consequences: readonly ApiConsequence[],
): { title: string; body: string; saveLabel: string } {
  const count = changes.length;
  const title = count === 1 ? (changes[0]?.description ?? "1 unsaved change") : `${count} unsaved changes`;
  const asking = consequences.filter((consequence) => consequence.asks !== null);
  const said = consequences.map(({ summary }) => summary).join(" ");
  const body =
    consequences.length === 0
      ? count === 1
        ? "It applies from the next token request."
        : "Saved together, they apply from the next token request."
      : asking.length > 0
        ? `${said} Saving asks you first.`
        : said;
  const saveLabel = `${count === 1 ? "Save change" : `Save ${count} changes`}${asking.length > 0 ? "…" : ""}`;

  return { title, body, saveLabel };
}
