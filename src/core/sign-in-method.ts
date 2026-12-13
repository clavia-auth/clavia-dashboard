/**
 * How an operator signed in, in words, from the ID token's `amr` (RFC 8176) as Clavia gives it: `pwd` a password,
 * `ext` another provider (Google, an enterprise connection), `hwk` and `swk` a passkey, `otp` a one-time code (an
 * authenticator app, a recovery code or an emailed code). `mfa` and `user` say nothing more about which.
 *
 * "a password and a one-time code", "a passkey"; null when `amr` names nothing this knows, so the console says
 * nothing rather than something wrong.
 */
export function signInMethod(amr: readonly string[]): string | null {
  const methods = new Set(amr);
  const words = [
    methods.has("pwd") ? "a password" : null,
    methods.has("ext") ? "another provider" : null,
    methods.has("hwk") || methods.has("swk") ? "a passkey" : null,
    methods.has("otp") ? "a one-time code" : null,
  ].filter((word) => word !== null);

  return words.length === 0 ? null : words.join(" and ");
}

/** Whether the sign-in took two factors, or a passkey, which Clavia counts as two (`mfa`). */
export function isMultiFactor(amr: readonly string[]): boolean {
  return amr.includes("mfa");
}
