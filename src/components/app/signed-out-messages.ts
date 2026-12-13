/**
 * What the signed-out page says for each reason a session ended or a sign-in was refused (`/signed-out?reason=…`).
 * A plain module: the page and its test read it, and a server action names its reasons from here.
 */

export type SignedOutMessage = Readonly<{ title: string; description: string }>;

/**
 * The operator revoked the signing key their own dashboard token was signed with: Clavia refuses that token now, so
 * they sign in again (`rotateAndRevokeSigningKey`, `revokeSigningKey`).
 */
export const SIGNING_KEY_REVOKED = "signing_key_revoked";

/**
 * Each in two sentences at most: what happened, then what to do. The wait after a revoked key is the SDK's: it
 * fetches the key set again on an unknown key at most every five seconds (`@clavia-auth/core` 0.13.1).
 */
export const SIGNED_OUT_MESSAGES: Readonly<Record<string, SignedOutMessage>> = {
  access_denied: {
    title: "No access to the dashboard",
    description:
      "Clavia did not grant you the Management API. Ask an administrator for a role on it, then sign in again.",
  },
  unknown_attempt: {
    title: "That sign-in has expired",
    description: "It took too long, or was started in another browser. Start again from here.",
  },
  provider_error: {
    title: "Signing in did not work",
    description:
      "Clavia could not complete the sign-in. If a signing key was just revoked, wait a few seconds and try again; otherwise the server's logs say why.",
  },
  unreachable: {
    title: "Clavia cannot be reached",
    description:
      "The dashboard could not connect to Clavia to sign you in. Try again in a moment; if it keeps failing, the server's logs say why.",
  },
  [SIGNING_KEY_REVOKED]: {
    title: "Sign in again",
    description:
      "The key you revoked had signed your own dashboard token, so Clavia no longer accepts it. Sign in again for a token signed by the new key, and if it fails at first, wait a few seconds.",
  },
};

export const SIGNED_OUT: SignedOutMessage = {
  title: "You're signed out",
  description: "Your dashboard session has ended. Sign in again to carry on.",
};

/** The message for `reason`, or the plain signed-out one for none or a reason this page does not know. */
export function signedOutMessage(reason: string | undefined): SignedOutMessage {
  return (
    (reason !== undefined && Object.hasOwn(SIGNED_OUT_MESSAGES, reason) ? SIGNED_OUT_MESSAGES[reason] : undefined) ??
    SIGNED_OUT
  );
}
