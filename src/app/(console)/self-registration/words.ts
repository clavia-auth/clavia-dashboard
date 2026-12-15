import type { ConsequenceDialogContent as DialogContent } from "@/components/app/consequence-action";
import type { State } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import type {
  ClientRegistrationMode,
  ClientRegistrationPolicy,
  InitialAccessToken,
  InitialAccessTokenState,
} from "@/core/management/schemas";

/**
 * What the Self-registration page says, apart from React so it is tested on its own. Clavia's rules are
 * docs/design/dynamic-client-registration.md's: registration is `off`, `token` (only a bearer of an initial access
 * token registers) or `open` (anyone, and what registers without a token is unvetted), set on the server, which the
 * Management API reports (`GET /client-registration`) with how long unused registrations are kept.
 */

/** A token's state as its row shows it: the live one in place, the others ended, a fact rather than a fault. */
export const TOKEN_STATES: Readonly<Record<InitialAccessTokenState, { state: State; label: string }>> = {
  active: { state: "in-place", label: "Active" },
  used_up: { state: "recommended", label: "Used up" },
  expired: { state: "recommended", label: "Expired" },
  revoked: { state: "recommended", label: "Revoked" },
};

/**
 * The states the token list filters by (`?state=`), in the order the filter offers them. Clavia applies the same rule
 * as each token's `state`: revoked, then expired, then used up.
 */
export const STATE_FILTERS: readonly InitialAccessTokenState[] = ["active", "used_up", "expired", "revoked"];

/** The `state` the URL asks for, or none when it names no such state. */
export function stateFrom(value: string | undefined): InitialAccessTokenState | undefined {
  return STATE_FILTERS.find((state) => state === value);
}

/** "3 of 10": the registrations a token has made, of those it may. */
export function registrationsUsed(token: Pick<InitialAccessToken, "uses" | "max_uses">): string {
  return `${token.uses} of ${token.max_uses}`;
}

/**
 * When a token stops, as far as it still matters: an active token's date, an expired one's; none for a token used up or
 * revoked, which stopped for another reason.
 */
export function tokenExpiry(token: Pick<InitialAccessToken, "state" | "expires_at">): string | null {
  return token.state === "active" || token.state === "expired" ? formatDate(token.expires_at) : null;
}

/** The "Who may register" fact, from the server's `CLAVIA_CLIENT_REGISTRATION`. */
export function whoMayRegister(mode: ClientRegistrationMode): string {
  switch (mode) {
    case "off":
      return "Nobody: registration is off on the server, whatever tokens are issued here.";
    case "token":
      return "Only holders of an access token issued here.";
    case "open":
      return "Anyone. Holders of an access token issued here register as usual; anyone else registers unvetted.";
  }
}

/** "1 day", "30 days". */
function days(count: number): string {
  return count === 1 ? "1 day" : `${count.toLocaleString("en")} days`;
}

/**
 * The "Unused registrations" fact: how long the daily purge keeps an application never used, an unvetted one apart,
 * and an unvetted one no longer used, as the server is set.
 */
export function unusedRegistrations(
  policy: Pick<
    ClientRegistrationPolicy,
    "unused_lifetime_days" | "open_unused_lifetime_days" | "open_idle_lifetime_days"
  >,
): string {
  return `Deleted when never used: after ${days(policy.unused_lifetime_days)}, or ${days(policy.open_unused_lifetime_days)} if unvetted. An unvetted application issued no token for ${days(policy.open_idle_lifetime_days)} is deleted too.`;
}

/** Revoking a token, which cannot be undone: the applications it registered stay. */
export function revokeTokenDialog({ description, uses }: { description: string; uses: number }): DialogContent {
  return {
    title: `Revoke “${description}”?`,
    children: "To let the partner carry on, issue them another token first.",
    irreversible: true,
    stops: "Registrations with this token, at once.",
    keeps:
      uses === 0
        ? "The other tokens."
        : `The ${uses === 1 ? "application" : `${uses} applications`} it registered, and the other tokens.`,
    requirement: "Needs delete:initial_access_tokens: you hold it.",
    confirmWord: description,
    confirmLabel: "Revoke token",
  };
}
