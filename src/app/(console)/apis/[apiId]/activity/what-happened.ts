import { describeEvent } from "@/components/audit/describe";
import type { AuditEvent } from "@/core/management/schemas";

export { byWhom } from "../../../roles/[roleId]/activity/what-happened";

/** The Management API's names of an API's fields, as a change lists them, in words. */
const FIELDS: Readonly<Record<string, string>> = {
  name: "name",
  permissions: "permissions",
  enforce_policies: "whether it enforces roles",
  allow_skipping_consent: "whether your applications skip consent",
  access_token_format: "token format",
  mfa_policy: "sign-in strength",
  claims: "custom claims",
  allow_openly_registered_clients: "whether it accepts unvetted applications",
  user_access: "which applications may act for people",
  "authorization.clients": "the applications speaking for it",
  "authorization.denial_reasons": "whether denials say why",
};

/** "a", "a and b", "a, b and c". */
function listed(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}

/**
 * What one of an API's own events says, in a line: its creation (under the audience it was given), what a change
 * touched (the trail names the fields, never their values), its fine-grained authorization turned on or off and its
 * model written, or its deletion. Grants and tokens are recorded against the application, so they are on its Activity.
 */
export function whatHappened(event: Pick<AuditEvent, "type" | "details">): string {
  const { details } = event;
  switch (event.type) {
    case "resource_server.created":
      return typeof details.identifier === "string" ? `Created, for the audience ${details.identifier}` : "Created";
    case "resource_server.updated": {
      const fields = Array.isArray(details.fields)
        ? details.fields.filter((field): field is string => typeof field === "string")
        : [];
      return fields.length === 0 ? "Changed" : `Changed its ${listed(fields.map((field) => FIELDS[field] ?? field))}`;
    }
    case "resource_server.deleted":
      return "Deleted";
    case "resource_server.authorization_enabled":
      return "Fine-grained authorization turned on";
    case "resource_server.authorization_disabled":
      return details.store_deleted === true
        ? "Fine-grained authorization turned off, and its store deleted"
        : "Fine-grained authorization turned off; its store is kept";
    case "resource_server.authorization_model_written":
      return typeof details.model === "string"
        ? `A new authorization model written (${details.model})`
        : "A new authorization model written";
    default:
      return describeEvent(event.type).label;
  }
}
