import type { AuditEvent } from "@/core/management/schemas";

/** The Management API's names of a role's fields, as a change lists them, in words. */
const FIELDS: Readonly<Record<string, string>> = {
  name: "name",
  description: "description",
  permissions: "permissions",
  provisionable: "whether a directory may grant it",
};

/**
 * What one of a role's own events says, in a line: its creation (under the name it had), what a change touched (the
 * trail names the fields, never their values) or its deletion. Giving and taking the role are recorded against the
 * person, so they are on the person's Activity tab, not here.
 */
export function whatHappened(event: Pick<AuditEvent, "type" | "details">): string {
  const { name, fields } = event.details;
  switch (event.type) {
    case "role.created":
      return typeof name === "string" ? `Created as “${name}”` : "Created";
    case "role.updated": {
      const changed = Array.isArray(fields) ? fields.map((field) => FIELDS[field] ?? field) : [];
      if (changed.length === 0) return "Changed";
      const list = changed.length === 1 ? changed[0] : `${changed.slice(0, -1).join(", ")} and ${changed.at(-1)}`;

      return `Changed its ${list}`;
    }
    case "role.deleted":
      return typeof name === "string" ? `Deleted “${name}”` : "Deleted";
    default:
      return "";
  }
}

/**
 * Who acted, in a few words: a person by their address when the operator may read it, else what kind of caller. The
 * system actor is Clavia itself, a shell command or something it did on its own: nobody in the dashboard.
 */
export function byWhom(actor: AuditEvent["actor"], users: Readonly<Record<string, string>>): string {
  switch (actor.kind) {
    case "person":
      return (actor.user_id !== null ? users[actor.user_id] : undefined) ?? "An operator";
    case "application":
      return "An application";
    case "provisioning":
      return "A directory";
    case "system":
      return "Clavia";
    case "anonymous":
      return "Nobody signed in";
  }
}
