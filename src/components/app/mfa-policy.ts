import type { MfaPolicy } from "@/core/management/schemas";

/** What the policy is set on: an application, an API, or the server's own API (the Management API). */
export type MfaPolicyTarget = "application" | "api" | "system";

/**
 * The words an operator reads for each policy. A plain module, so the forms (client components) and their pages
 * (server components) share it.
 */
export function mfaPolicyOptions(
  target: MfaPolicyTarget,
): readonly { value: MfaPolicy; label: string; description: string }[] {
  const who =
    target === "application"
      ? "Whoever signs in through this application"
      : target === "api"
        ? "Whoever a token for this API is issued to"
        : "Every administrator";
  const when = target === "api" ? "It applies from the next authorization." : "It applies from the next sign-in.";

  return [
    {
      value: "optional",
      label: "Whatever the sign-in asks",
      description: `No more than the application asks for. Someone who set up a second factor is asked for it anyway. ${when}`,
    },
    {
      value: "required",
      label: "A second factor is required",
      description: `${who} must give more than one factor. Someone signed in with one is asked for another without typing their password again; someone with none sets one up on the way, if their address is verified. ${when}`,
    },
    {
      value: "phishing_resistant",
      label: "A passkey is required",
      description: `${who} must sign in with a passkey, which a fake sign-in page cannot capture. Someone signed in another way uses their passkey without signing in again; someone without one makes one on the way, and a recovery code never stands in for it. Refused while passkeys are turned off on the server. ${when}`,
    },
  ];
}
