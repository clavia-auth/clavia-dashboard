import { spanWords } from "@/core/keys";
import type { Webhook, WebhookDelivery } from "@/core/management/schemas";

/** How many webhooks Clavia keeps at most: a twenty-first is refused (`409`). */
export const MAX_WEBHOOKS = 20;

/**
 * How long a webhook may fail every delivery before Clavia switches it off (`WebhookEndpoint::DEAD_AFTER_DAYS`): the
 * clock starts at the first failure after the last success, and switching the webhook on or off starts it over.
 */
export const DEAD_AFTER_DAYS = 5;

/** How long the previous secret signs beside a new one after a rotation. */
export const SECRET_OVERLAP_HOURS = 24;

const DAY = 24 * 3600 * 1000;

/** The host a URL names; the URL itself when it does not parse (Clavia never stores one that does not). */
export function webhookHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** What an operator calls a webhook: its description, or the host it posts to when it has none. */
export function webhookName(webhook: Pick<Webhook, "description" | "url">): string {
  const description = webhook.description.trim();

  return description === "" ? webhookHost(webhook.url) : description;
}

/** A webhook's state, as one of the design system's four and the word for it. */
export type WebhookState = Readonly<{ state: "in-place" | "attention" | "recommended"; label: string }>;

/**
 * On, failing (on, every delivery failing since `failing_since`, for how long), off by an operator's choice, or off
 * because Clavia switched it off after five days of failures: that one needs the operator, an operator's own does not.
 */
export function webhookState(
  webhook: Pick<Webhook, "is_enabled" | "disabled_reason" | "failing_since"> & Partial<Pick<Webhook, "disabled_at">>,
  now: number,
): WebhookState {
  if (!webhook.is_enabled) {
    if (webhook.disabled_reason === "failing") return { state: "attention", label: "Switched off by Clavia" };
    // Since when, where Clavia says (0.15, `disabled_at`): as "Failing for" says how long (issue 253).
    const offSince = webhook.disabled_at ?? null;
    return {
      state: "recommended",
      label: offSince === null ? "Off" : `Off for ${shortSpan(now - Date.parse(offSince))}`,
    };
  }
  if (webhook.failing_since !== null) {
    return { state: "attention", label: `Failing for ${shortSpan(now - Date.parse(webhook.failing_since))}` };
  }

  return { state: "in-place", label: "On" };
}

/** The same state in a list's cell, where the duration is left to the webhook's page. */
export function webhookStateWord(webhook: Pick<Webhook, "is_enabled" | "disabled_reason" | "failing_since">): string {
  if (!webhook.is_enabled) return webhook.disabled_reason === "failing" ? "Switched off by Clavia" : "Off";

  return webhook.failing_since !== null ? "Failing" : "On";
}

/** "3 h", "2 days", "12 min": how long something has lasted, in a chip. */
export function shortSpan(milliseconds: number): string {
  const minutes = Math.max(0, Math.floor(milliseconds / 60_000));
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days >= 1) return days === 1 ? "1 day" : `${days} days`;
  if (hours >= 1) return `${hours} h`;

  return minutes >= 1 ? `${minutes} min` : "under a minute";
}

/** When Clavia switches a failing webhook off if nothing gets through before then. */
export function switchOffAt(failingSince: string): Date {
  return new Date(Date.parse(failingSince) + DEAD_AFTER_DAYS * DAY);
}

/** Until when two secrets sign every delivery after a rotation; null once only the current one does. */
export function secondSecretUntil(webhook: Pick<Webhook, "previous_secret_until">, now: number): Date | null {
  if (webhook.previous_secret_until === null) return null;
  const until = new Date(webhook.previous_secret_until);

  return until.getTime() > now ? until : null;
}

/** A failing webhook's notice: how long, what the receiver answered last, and what Clavia does next. */
export type FailingNotice = Readonly<{ tone: "attention" | "danger"; title: string; body: string }>;

/**
 * What to tell the operator about a webhook that does not get its deliveries through, or null when it does. `last` is
 * its latest delivery, when the operator may read deliveries (they name the events sent): its answer is quoted.
 */
export function failingNotice(
  webhook: Pick<Webhook, "is_enabled" | "disabled_reason" | "failing_since"> & Partial<Pick<Webhook, "disabled_at">>,
  last: Pick<WebhookDelivery, "last_status_code" | "last_failure"> | null,
  now: number,
  formatDate: (at: Date) => string,
): FailingNotice | null {
  if (!webhook.is_enabled) {
    // When Clavia switched it off (Clavia 0.15, `disabled_at`): null when not known, and absent from an older Clavia.
    const offSince = webhook.disabled_at ?? null;
    return webhook.disabled_reason === "failing"
      ? {
          tone: "danger",
          title:
            offSince === null
              ? "Clavia switched this webhook off"
              : `Clavia switched this webhook off on ${formatDate(new Date(offSince))}`,
          body: `Every delivery failed for ${DEAD_AFTER_DAYS} days. Nothing is sent to it until you switch it on again, once the receiver answers; its deliveries show why they failed.`,
        }
      : null;
  }
  if (webhook.failing_since === null) return null;
  const answer = last === null ? "" : `${lastAnswer(last)} `;

  return {
    tone: "attention",
    title: `Deliveries have failed for ${spanWords(now - Date.parse(webhook.failing_since))}`,
    body: `${answer}Events are kept and retried. If nothing gets through by ${formatDate(switchOffAt(webhook.failing_since))}, Clavia switches the webhook off.`,
  };
}

/** Why the last attempt failed, in the operator's words. */
export const FAILURES: Readonly<Record<NonNullable<WebhookDelivery["last_failure"]>, string>> = {
  status: "The receiver answered with an error",
  connection: "No answer within ten seconds",
  refused_url: "The address now resolves to a private network",
  disabled: "Not sent: the webhook was switched off",
  event_purged: "Not sent: the event was purged",
};

/** The latest answer, as a sentence of the failing notice. */
function lastAnswer(last: Pick<WebhookDelivery, "last_status_code" | "last_failure">): string {
  if (last.last_failure === "status" && last.last_status_code !== null) {
    return `The receiver answers ${last.last_status_code}.`;
  }
  if (last.last_failure !== null) return `${FAILURES[last.last_failure]}.`;

  return "";
}

/** A delivery's state: queued, retrying after a failure, delivered, or given up (after eight attempts, or never sent). */
export function deliveryState(delivery: Pick<WebhookDelivery, "status" | "attempts">): {
  state: "in-place" | "attention" | "recommended" | "irreversible";
  label: string;
} {
  switch (delivery.status) {
    case "succeeded":
      return { state: "in-place", label: "Delivered" };
    case "abandoned":
      return { state: "irreversible", label: "Abandoned" };
    case "pending":
      return delivery.attempts === 0
        ? { state: "recommended", label: "Queued" }
        : { state: "attention", label: "Retrying" };
  }
}
