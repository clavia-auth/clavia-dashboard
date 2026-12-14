import type { AuditEvent } from "@/core/management/schemas";

import { describeEvent } from "./describe";

/** How an event shows in the Event column: a sign-in and a refusal as states, everything else as a fact. */
export type EventMark =
  | Readonly<{ kind: "state"; state: "in-place" | "attention"; label: string }>
  | Readonly<{ kind: "fact"; label: string }>;

export function eventMark(event: Pick<AuditEvent, "type" | "outcome">): EventMark {
  if (event.type === "authentication.succeeded") return { kind: "state", state: "in-place", label: "Signed in" };
  if (event.type === "authentication.failed") return { kind: "state", state: "attention", label: "Refused" };
  if (event.outcome === "failure" || describeEvent(event.type).tone === "danger") {
    return { kind: "state", state: "attention", label: describeEvent(event.type).label };
  }

  return { kind: "fact", label: describeEvent(event.type).label };
}

/** Why a sign-in was refused (Clavia's `SignInRefusal`), in a few words. */
export const REFUSALS: Readonly<Record<string, string>> = {
  throttled: "Too many attempts",
  unknown_account: "No such account",
  wrong_password: "Wrong password",
  wrong_second_factor: "Wrong second factor",
  unknown_passkey: "A passkey Clavia does not know",
  invalid_passkey: "The passkey did not verify",
  passkey_counter_regressed: "The passkey's counter went back: it may be cloned",
  wrong_code: "Wrong code",
  cancelled: "Turned down at the provider",
  started_in_another_browser: "Finished in another browser",
  expired: "Took too long",
  provider_failed: "The provider failed",
  no_verified_email: "The provider vouched for no address",
  address_already_used: "The address belongs to another account",
  account_disabled: "The account is deactivated",
  email_not_verified: "The address is not confirmed",
  not_available: "The application does not offer that connection",
  not_provisioned: "Not provisioned by the directory",
};
