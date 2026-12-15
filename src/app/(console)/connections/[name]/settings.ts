import { isEnterprise } from "@/core/connections";
import { keepEdits } from "@/core/drafts";
import type { Connection } from "@/core/management/schemas";

/**
 * The rules of a sign-in method's Settings card, apart from React so they are tested on their own: which fields its
 * kind has, what the card holds, and what saving it sends, which is only what changed (a PATCH), so a save never
 * restates a setting someone else changed meanwhile (issue 256).
 */

/** The card as the operator edits it: every field text or a switch. */
export type ConnectionDraft = {
  display_name: string;
  is_domain_connection: boolean;
  allow_sign_up: boolean;
  require_verified_email: boolean;
  offer_passkeys: boolean;
  require_provisioning: boolean;
  oidc_issuer: string;
  oidc_client_id: string;
  /** A new secret; empty keeps the one Clavia holds, which it never shows. */
  oidc_client_secret: string;
  oidc_scope: string;
};

export type ConnectionSetting = keyof ConnectionDraft;

/** What saving sends: the settings changed, as the Management API takes them. */
export type ConnectionPatch = Partial<Record<ConnectionSetting, string | boolean>>;

/**
 * The fields a kind of sign-in method has: a pool's self-service switches, the passkey offer of a pool and of the
 * `email` connection, provisioning only for either kind of enterprise connection, an OpenID provider's client.
 * Whether it is on is never one: switching it off goes through More.
 */
export function settingsOf(strategy: Connection["strategy"]): readonly ConnectionSetting[] {
  const pool = strategy === "database";

  return [
    "display_name",
    "is_domain_connection",
    ...(pool ? (["allow_sign_up", "require_verified_email"] as const) : []),
    ...(pool || strategy === "passwordless" ? (["offer_passkeys"] as const) : []),
    ...(isEnterprise(strategy) ? (["require_provisioning"] as const) : []),
    ...(strategy === "oidc" ? (["oidc_issuer", "oidc_client_id", "oidc_client_secret", "oidc_scope"] as const) : []),
  ];
}

/** The card as it starts: the sign-in method as Clavia keeps it. */
export function connectionDraftOf(connection: Connection): ConnectionDraft {
  return {
    display_name: connection.display_name,
    is_domain_connection: connection.is_domain_connection,
    allow_sign_up: connection.allow_sign_up,
    require_verified_email: connection.require_verified_email,
    offer_passkeys: connection.offer_passkeys,
    require_provisioning: connection.require_provisioning,
    oidc_issuer: connection.oidc_issuer ?? "",
    oidc_client_id: connection.oidc_client_id ?? "",
    oidc_client_secret: "",
    oidc_scope: connection.oidc_scope ?? "",
  };
}

/** The draft as Clavia reads it: text without the spaces around it. */
function valuesOf(draft: ConnectionDraft): Readonly<Record<ConnectionSetting, string | boolean>> {
  return Object.fromEntries(
    Object.entries(draft).map(([setting, value]) => [setting, typeof value === "string" ? value.trim() : value]),
  ) as Record<ConnectionSetting, string | boolean>;
}

/**
 * What saving sends: the kind's settings that differ from Clavia's copy. An OpenID provider's issuer, client ID or
 * scope left empty is not sent, so Clavia keeps what it holds, and so is a client secret left empty.
 */
export function connectionPatchOf(
  strategy: Connection["strategy"],
  copy: ConnectionDraft,
  draft: ConnectionDraft,
): ConnectionPatch {
  const before = valuesOf(copy);
  const after = valuesOf(draft);

  return Object.fromEntries(
    settingsOf(strategy)
      .filter(
        (setting) => before[setting] !== after[setting] && !(setting.startsWith("oidc_") && after[setting] === ""),
      )
      .map((setting) => [setting, after[setting]]),
  );
}

/** The draft over a newer copy, after a save refused because the sign-in method changed meanwhile. */
export function keptConnection(base: ConnectionDraft, mine: ConnectionDraft, theirs: ConnectionDraft): ConnectionDraft {
  return keepEdits(base, mine, theirs, valuesOf);
}
