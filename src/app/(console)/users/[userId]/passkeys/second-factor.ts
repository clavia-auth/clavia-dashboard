import type { User } from "@/core/management/schemas";

/** What the Passkeys tab can say of an account's authenticator app and recovery codes. */
export type SecondFactor = Readonly<{
  /** The authenticator app, in a word or two. */
  app: "Set up" | "Not set up" | "Not known";
  /** Why the app's state is what it is, when the word alone would mislead. */
  note: string | null;
  /** Whether a reset would remove anything: only when two-factor is on. */
  resettable: boolean;
}>;

/**
 * What the Management API tells of an authenticator app: `mfa_enrolled` is on for an app or a passkey, and
 * `passkey_count` counts the passkeys. So with no passkey, `mfa_enrolled` is the app; with a passkey, it says nothing
 * of the app, and the tab says so instead of guessing. Recovery codes are not counted by the API at all.
 */
export function secondFactor(user: Pick<User, "mfa_enrolled" | "passkey_count">): SecondFactor {
  if (!user.mfa_enrolled) {
    return { app: "Not set up", note: null, resettable: false };
  }
  if (user.passkey_count === 0) {
    return { app: "Set up", note: null, resettable: true };
  }

  return {
    app: "Not known",
    note: "Their passkeys turn two-factor on, and the Management API does not say whether an authenticator app is set up beside them.",
    resettable: true,
  };
}
