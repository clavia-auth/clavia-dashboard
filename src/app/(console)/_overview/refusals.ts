import type { AuditEvent } from "@/core/management/schemas";

/**
 * Why sign-ins were refused, as Clavia records it on each `authentication.failed` event (`details.reason`, its
 * `SignInRefusal`): said to the audit trail, never to the person, who sees one message whatever the reason.
 */
const REASONS: Readonly<Record<string, string>> = {
  throttled: "Too many attempts",
  unknown_account: "No such account",
  wrong_password: "Wrong password",
  wrong_second_factor: "Wrong second factor",
  unknown_passkey: "Passkey not known",
  invalid_passkey: "Passkey did not verify",
  passkey_counter_regressed: "Passkey may be cloned",
  wrong_code: "Wrong emailed code",
  cancelled: "Turned down at the provider",
  started_in_another_browser: "Finished in another browser",
  expired: "Took too long",
  provider_failed: "The provider failed",
  no_verified_email: "No verified address from the provider",
  address_already_used: "Address used by another account",
  account_disabled: "Account deactivated",
  email_not_verified: "Address not verified",
  not_available: "Sign-in method not offered",
  not_provisioned: "Not provisioned by the directory",
};

/** A reason in words; one this dashboard does not know by its own name, and none at all as such. */
export function reasonLabel(reason: string | null): string {
  if (reason === null) return "No reason recorded";

  return Object.hasOwn(REASONS, reason) ? (REASONS[reason] ?? reason) : reason;
}

export type ReasonCount = Readonly<{ reason: string | null; label: string; count: number }>;

/** The refused sign-ins grouped by their reason, the most frequent first (ties in the reasons' own order). */
export function refusalReasons(events: readonly Pick<AuditEvent, "details">[]): ReasonCount[] {
  const counts = new Map<string | null, number>();
  for (const event of events) {
    const reason = typeof event.details.reason === "string" ? event.details.reason : null;
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }

  return [...counts.entries()]
    .map(([reason, count]) => ({ reason, label: reasonLabel(reason), count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * The address the most refusals came from, when it is more than one: a single client guessing is worth a look. Null
 * when no address sent two, or the trail recorded none.
 */
export function busiestAddress(
  events: readonly Pick<AuditEvent, "client_address">[],
): Readonly<{ address: string; count: number }> | null {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.client_address !== null) counts.set(event.client_address, (counts.get(event.client_address) ?? 0) + 1);
  }
  let busiest: { address: string; count: number } | null = null;
  for (const [address, count] of counts) {
    if (busiest === null || count > busiest.count) busiest = { address, count };
  }

  return busiest !== null && busiest.count >= 2 ? busiest : null;
}
