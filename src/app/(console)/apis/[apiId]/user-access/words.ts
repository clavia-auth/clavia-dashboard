import type { UserAccess } from "@/core/management/schemas";

/**
 * What switching an API's user access says, both ways, apart from React so it is tested on its own. Admitting only
 * granted applications refuses every application acting for people that holds no user grant, and revokes the tokens
 * Clavia holds for people there beyond each grant (`WithdrawUngrantedTokens`); admitting every application again lifts
 * the limit the grants set, and keeps them, unread.
 */
export type AccessSwitch = Readonly<{
  title: string;
  intro: string;
  steps: readonly string[];
  stops: string;
  keeps: string;
  confirmLabel: string;
}>;

/** "Acme Reports", "Acme Reports and Billing", "A, B and C". */
function listed(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;
}

export function accessSwitch(
  to: UserAccess,
  api: Readonly<{ name: string; jwt: boolean }>,
  /** The applications acting for people there with no user grant: those switching to `granted` refuses. */
  losing: readonly string[],
): AccessSwitch {
  if (to === "all") {
    return {
      title: `Admit every application to ${api.name}?`,
      intro: "Every application that signs people in may then ask for a token for it on their behalf.",
      steps: [
        `Any application acting for people may ask for a token for ${api.name}, carrying what the person's roles and consent allow.`,
        "The user grants below are kept, but no longer read.",
      ],
      stops: `The limit the user grants set: an application may then carry any of ${api.name}'s permissions for people, not only those ticked.`,
      keeps:
        "The grants themselves, read again once you admit only granted applications. Roles and consent still apply.",
      confirmLabel: "Admit every application",
    };
  }
  const revoked = api.jwt
    ? "Their opaque tokens for people there are revoked at once; a JWT they already hold stays good until it expires, wherever the API checks it alone."
    : "The tokens they hold for people there are revoked at once.";

  return {
    title: `Admit only granted applications to ${api.name}?`,
    intro: "Only the applications granted below may then ask for a token for it on a person's behalf.",
    steps: [
      `Only the applications granted below may ask for a token for ${api.name} for a person, each up to its grant.`,
      losing.length === 0
        ? "Every application acting for people here holds a user grant: none is refused."
        : `${listed(losing)} ${losing.length === 1 ? "holds" : "hold"} no user grant here, and ${losing.length === 1 ? "is" : "are"} refused before anyone signs in.`,
      "Tokens held for people beyond an application's grant are revoked.",
    ],
    stops:
      losing.length === 0
        ? "What goes beyond each application's grant, in the tokens it holds for people here."
        : `${listed(losing)}, for people, on ${api.name}. ${revoked}`,
    keeps:
      "The granted applications, up to their grants. Refresh tokens are kept: the next refresh narrows or refuses.",
    confirmLabel: "Admit only granted",
  };
}
