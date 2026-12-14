import type { User, UserSession } from "@/core/management/schemas";

import type { AccountConnection } from "./data";
import { signInPhrase } from "./sessions/methods";

/**
 * What a user's tabs call the person in their sentences ("What Grace may do"): their given name, else their full
 * name, else their address. Never empty: the address always is something.
 */
export function callName(user: Pick<User, "given_name" | "name" | "email">): string {
  const given = user.given_name?.trim();
  if (given) return given;
  const name = user.name?.trim();

  return name ? name : user.email;
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A day, as the user's page writes one ("14 March 2026"), in UTC so the server and the browser agree. */
export function day(instant: string): string {
  return DAY.format(new Date(instant));
}

/**
 * How the person gets in, as the Password card's description says it, from what `User` tells: `has_password`, and
 * `passkey_count` and `mfa_enrolled` for the rest. `mfa_enrolled` with no passkey is an authenticator app; an
 * account with passkeys may hold an app too, which `User` cannot tell, so the passkey is what is named. A linked
 * account (Google, an enterprise connection) is not on `User`, so an account with neither a password nor a passkey
 * is said to have neither, never "cannot sign in".
 */
export function signInDescription(
  user: Pick<User, "given_name" | "name" | "email" | "has_password" | "passkey_count" | "mfa_enrolled">,
): string {
  const name = callName(user);
  const passkey = user.passkey_count > 0;
  if (user.has_password && passkey) return `${name} signs in with a passkey and has a password as well.`;
  if (user.has_password) {
    return user.mfa_enrolled
      ? `${name} signs in with a password and an authenticator app.`
      : `${name} signs in with a password.`;
  }
  if (passkey) return `${name} signs in with a passkey and has no password.`;

  return `${name} has neither a password nor a passkey.`;
}

/**
 * How a person outside a pool gets in, as the Sign-in card's description says it: through their connection, named by
 * its display name ("through Google"), or, for the built-in passwordless one (`email`), with a code or link emailed to
 * them. A passkey is said to be held rather than how it is used (alone, or after the connection), which `User` cannot
 * tell; `mfa_enrolled` with no passkey is an authenticator app, as on the Password card. The connection is null when
 * it cannot be read, which leaves an account outside a pool only in `email` (`takesPassword`).
 */
export function signInElsewhere(
  user: Pick<User, "given_name" | "name" | "email" | "connection" | "passkey_count" | "mfa_enrolled">,
  connection: AccountConnection | null,
): string {
  const name = callName(user);
  const how =
    connection === null || connection.strategy === "passwordless"
      ? "with a code or link emailed to them"
      : `through ${connection.display_name}`;
  if (user.passkey_count > 0) return `${name} signs in ${how}, and has a passkey.`;
  if (user.mfa_enrolled) return `${name} signs in ${how} and an authenticator app.`;

  return `${name} signs in ${how}.`;
}

/**
 * The person's last sign-in, as far as Clavia's open sessions tell it: the newest session's start, and how it was
 * made (its `amr`, or the connection that vouched for an external one). Null once every session has ended: the
 * Management API keeps no other record of it on the account.
 */
export function lastSignIn(
  sessions: readonly Pick<UserSession, "created_at" | "amr" | "connection">[],
): { at: string; how: string | null } | null {
  const newest = sessions.reduce<(typeof sessions)[number] | null>(
    (latest, session) =>
      latest === null || Date.parse(session.created_at) > Date.parse(latest.created_at) ? session : latest,
    null,
  );
  if (newest === null) return null;
  if (newest.amr.includes("ext")) return { at: newest.created_at, how: `through ${newest.connection}` };
  const phrase = signInPhrase(newest.amr);

  return { at: newest.created_at, how: phrase !== null ? `with ${phrase}` : null };
}
