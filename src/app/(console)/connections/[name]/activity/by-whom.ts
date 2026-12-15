import type { AuditEvent } from "@/core/management/schemas";

/** The names an event's actor is shown by, as far as the operator may read them. */
export type ActorNames = Readonly<{
  users: Readonly<Record<string, string>>;
  clients: Readonly<Record<string, string>>;
}>;

/**
 * Who acted: a person by their address, an application by its name, as far as the operator may read them. The system
 * actor is Clavia itself, a shell command or something it did on its own: nobody in the dashboard.
 */
export function byWhom(event: Pick<AuditEvent, "actor">, names: ActorNames): string {
  const { actor } = event;
  switch (actor.kind) {
    case "person":
      return actor.user_id !== null ? (names.users[actor.user_id] ?? actor.user_id) : "A person";
    case "application":
      return actor.client_id !== null ? (names.clients[actor.client_id] ?? actor.client_id) : "An application";
    case "provisioning":
      return "A directory";
    case "system":
      return "Clavia";
    case "anonymous":
      return "Someone not signed in";
  }
}
