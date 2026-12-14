import type { ConsequenceDialogContent as DialogContent } from "@/components/app/consequence-action";
import type { State } from "@/components/clavia";
import { formatDate } from "@/core/connections";
import type { InitialAccessToken, InitialAccessTokenState } from "@/core/management/schemas";

/**
 * What the Self-registration page says, apart from React so it is tested on its own. Clavia's rules are
 * docs/design/dynamic-client-registration.md's: registration is `off`, `token` (only a bearer of an initial access
 * token registers) or `open` (anyone, and what registers without a token is unvetted), set on the server.
 */

/** A token's state as its row shows it: the live one in place, the others ended, a fact rather than a fault. */
export const TOKEN_STATES: Readonly<Record<InitialAccessTokenState, { state: State; label: string }>> = {
  active: { state: "in-place", label: "Active" },
  used_up: { state: "recommended", label: "Used up" },
  expired: { state: "recommended", label: "Expired" },
  revoked: { state: "recommended", label: "Revoked" },
};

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

/** Whether Clavia takes registrations now, as far as the dashboard can tell from Clavia's discovery document. */
export type Openness = "on" | "off" | "unknown";

/**
 * From the registration endpoint discovery names: Clavia publishes it (RFC 8414 §2) only while registration is `token`
 * or `open`, so its absence from a document that was read means `off`. The Management API does not say which of the two
 * it is.
 */
export function openness(discovered: boolean, endpoint: string | null): Openness {
  if (!discovered) return "unknown";

  return endpoint === null ? "off" : "on";
}

/** The "Who may register" fact. */
export function whoMayRegister(state: Openness): string {
  switch (state) {
    case "off":
      return "Nobody: registration is off on the server, whatever tokens are issued here.";
    case "on":
      return "Holders of an access token issued here. Where the server is set to open, anyone else too, unvetted.";
    case "unknown":
      return "Unknown: Clavia's discovery document could not be read. Reload to try again.";
  }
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
