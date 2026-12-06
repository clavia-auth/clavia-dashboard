import type { MfaPolicy } from "@/core/management/schemas";

/**
 * Every value of `mfa_policy`, weakest first: what a sign-in must have been for a person to be let in through an
 * application, or issued a token for an API. `phishing_resistant` is a sign-in with a passkey (the `acr` `phr`).
 */
export const MFA_POLICIES = ["optional", "required", "phishing_resistant"] as const satisfies readonly MfaPolicy[];
