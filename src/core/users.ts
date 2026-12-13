import type { ManagementErrorKind } from "@/core/management/errors";
import type { User } from "@/core/management/schemas";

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
