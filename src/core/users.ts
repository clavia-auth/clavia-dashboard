import type { ManagementErrorKind } from "@/core/management/errors";
import type { ConnectionStrategy, User } from "@/core/management/schemas";

/**
 * What the users list says of an account, from what Clavia's `GET /api/v1/users` gives for each: one status, and the
 * second factor it signs in with.
 */

export type AccountStatus = "active" | "deactivated" | "unconfirmed";

/** The one word for each status, the same on every page. */
export const ACCOUNT_STATUS_LABELS: Readonly<Record<AccountStatus, string>> = {
  active: "Active",
  deactivated: "Deactivated",
  unconfirmed: "Address unconfirmed",
};

/**
 * One status per account, the one to act on first. A deactivated account cannot sign in whatever its address, so
 * "Deactivated" wins; an active one whose address nobody confirmed is flagged, since a pool requiring a verified
 * address refuses it, and a password reset is the way it gets confirmed.
 */
export function accountStatus(user: Pick<User, "is_active" | "email_verified">): AccountStatus {
  if (!user.is_active) return "deactivated";

  return user.email_verified ? "active" : "unconfirmed";
}

/**
 * The second factor an account holds, as far as the list knows it: `mfa_enrolled` is true for an authenticator app or
 * a passkey, and `passkey_count` says how many passkeys. An account with passkeys may hold an app too, which the list
 * cannot tell, so it names the passkeys; enrolled with none, it is an app. Null when signing in asks for no second
 * factor.
 */
export function secondFactor(user: Pick<User, "mfa_enrolled" | "passkey_count">): string | null {
  if (user.passkey_count > 1) return `${user.passkey_count} passkeys`;
  if (user.passkey_count === 1) return "Passkey";

  return user.mfa_enrolled ? "Authenticator app" : null;
}

/**
 * Why an account was made but its invitation was not sent (`POST /api/v1/users/{id}/password-reset` refused), in
 * words that say the account exists, so the operator never believes a link is on its way.
 */
export function invitationNotSent(kind: ManagementErrorKind): string {
  const reason =
    kind === "service_unavailable"
      ? "no mail can be sent from this deployment"
      : kind === "rate_limited"
        ? "too many links were sent to this address lately; try again later"
        : kind === "forbidden"
          ? "your roles do not grant create:user_tickets, which sending it needs"
          : "Clavia did not send it";

  return `The account was made, but no invitation was sent: ${reason}. It has no password, so nobody can sign in with one until a link is sent from the user's page.`;
}

/**
 * A password as Clavia's Management API takes it (`UserCreate.password`, `UserUpdate.password`): 8 characters at
 * least, 256 at most. Characters are counted as code points, as the contract counts them, not as UTF-16 units: a
 * passphrase with emoji is not cut short. 256 characters are at most 1,024 bytes in UTF-8, Clavia's own bound.
 */
export const PASSWORD_LENGTH = { min: 8, max: 256 } as const;

export const PASSWORD_HELP = `${PASSWORD_LENGTH.min} to ${PASSWORD_LENGTH.max} characters.`;

/** Why a password cannot be given to Clavia, or null when it can. */
export function passwordProblem(password: string): string | null {
  const length = [...password].length;
  if (length < PASSWORD_LENGTH.min) return `At least ${PASSWORD_LENGTH.min} characters.`;
  if (length > PASSWORD_LENGTH.max) return `At most ${PASSWORD_LENGTH.max} characters.`;
  return null;
}

/**
 * Whether an account's password is worth offering to act on: sending it a link to choose one, or setting one. Only an
 * account in a pool (`database`) has a password that counts: Clavia's password sign-in looks in pools alone, and
 * `POST /api/v1/users/{id}/password-reset` refuses any other account (422). Another kind (social, OpenID Connect,
 * SAML, the passwordless one) signs in through its provider or an emailed code, so it is not offered.
 *
 * The kind comes from the account's connection (`strategy`, null when the operator cannot read connections or the read
 * failed). Unknown, the link and the password stay offered and Clavia's refusal answers, but for the `email` connection:
 * it is the built-in passwordless one, whose name no other connection can have.
 */
export function takesPassword(connection: string, strategy: ConnectionStrategy | null): boolean {
  if (strategy !== null) return strategy === "database";

  return connection !== "email";
}
