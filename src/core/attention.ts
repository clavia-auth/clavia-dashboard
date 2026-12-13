import type { SigningKey, Webhook } from "@/core/management/schemas";

/**
 * Something in a section that needs an operator before it breaks: a number on the section's link in the
 * navigation, and the sentence a screen reader says for it.
 */
export type Attention = Readonly<{ count: number; label: string }>;

/**
 * Webhooks whose receiver keeps failing: those still on with a first failure on record, and those Clavia switched
 * off after five days of failures. An operator's own switch-off is a choice, not a fault, and is not counted.
 */
export function webhookAttention(
  webhooks: readonly Pick<Webhook, "is_enabled" | "disabled_reason" | "failing_since">[],
): Attention | null {
  const count = webhooks.filter((webhook) =>
    webhook.is_enabled ? webhook.failing_since !== null : webhook.disabled_reason === "failing",
  ).length;

  return count === 0 ? null : { count, label: count === 1 ? "1 webhook failing" : `${count} webhooks failing` };
}

/**
 * Signing keys with an active key and no next one: the next rotation would then put a key nobody has seen in
 * charge, and relying parties that pin keys would refuse its tokens. With no key at all there is nothing to sign
 * with, which the Keys page says; no key is not this.
 */
export function signingKeyAttention(keys: readonly Pick<SigningKey, "status">[]): Attention | null {
  const active = keys.some((key) => key.status === "active");
  const next = keys.some((key) => key.status === "next");

  return active && !next ? { count: 1, label: "No next signing key" } : null;
}

/**
 * How long a session has left at most, in words: "5 h 12 min", "41 min", "under a minute"; null once it is past.
 * Its absolute lifetime only: an hour unused ends it sooner, which the top bar says beside it.
 */
export function remaining(deadline: number, now: number): string | null {
  const minutes = Math.floor((deadline - now) / 60_000);
  if (deadline <= now) return null;
  if (minutes < 1) return "under a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
