import { describeEvent } from "@/components/audit/describe";
import { eventsSummary } from "@/components/webhooks/events";
import type { AuditEvent } from "@/core/management/schemas";

export { byWhom } from "../../../roles/[roleId]/activity/what-happened";

/** The Management API's names of a webhook's fields, as a change lists them, in words. */
const FIELDS: Readonly<Record<string, string>> = {
  url: "address",
  description: "description",
  events: "events",
};

/** "a", "a and b", "a, b and c". */
function listed(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/** What a webhook hears, after "for": "every event", "User created", "3 event types". */
function hears(events: readonly string[]): string {
  const summary = eventsSummary(events);

  return summary === "Every event" ? "every event" : summary;
}

/**
 * What one of a webhook's own events says, in a line: added (to which host, for which events), what a change touched
 * (the trail names the fields sent, never their values, nor which way a switch went), its secret rotated, a test sent,
 * switched off by Clavia after days of failures, or deleted. The trail keeps the host only, never the path, which may
 * carry a receiver's own token.
 */
export function whatHappened(event: Pick<AuditEvent, "type" | "details">): string {
  const { details } = event;
  const list = (key: string): string[] => {
    const value = details[key];
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  };
  switch (event.type) {
    case "webhook.created": {
      const host = typeof details.host === "string" ? ` posting to ${details.host}` : "";
      const events = list("events");
      return `Added the webhook${host}${events.length > 0 ? `, for ${hears(events)}` : ""}`;
    }
    case "webhook.updated": {
      const fields = list("fields");
      const switched = fields.includes("is_enabled");
      const changed = fields.filter((field) => field !== "is_enabled").map((field) => FIELDS[field] ?? field);
      if (switched && changed.length === 0) return "Switched on or off";
      if (changed.length === 0) return "Changed";
      return `${switched ? "Switched on or off, and changed" : "Changed"} its ${listed(changed)}`;
    }
    case "webhook.secret_rotated":
      return "Rotated the signing secret: both signed for 24 hours";
    case "webhook.tested":
      return "Sent a test event";
    case "webhook.disabled":
      // Since Clavia #448 an operator's switch-off is this event too, with `reason: operator`, its actor theirs;
      // Clavia's own, after days of failures, says `reason: failing`. Only the latter is Clavia's doing.
      if (details.reason !== "failing") return "Switched off";
      return typeof details.days === "number"
        ? `Switched off by Clavia: every delivery failed for ${details.days} days`
        : "Switched off by Clavia: every delivery kept failing";
    case "webhook.deleted":
      return typeof details.host === "string" ? `Deleted; it posted to ${details.host}` : "Deleted";
    default:
      return describeEvent(event.type).label;
  }
}
