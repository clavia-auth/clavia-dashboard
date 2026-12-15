import type { AuditEvent } from "@/core/management/schemas";

import type { AuditNames } from "./names";

/** The names an actor is shown by, as far as the operator may read them. */
export type ActorNames = Pick<AuditNames, "users" | "clients">;

/**
 * An actor in a few words. `mono` when it is an id nobody named; `phrase` when it says what kind of caller acted
 * ("A person") rather than naming one, so a sentence can carry it ("By a person").
 */
export type ActorName = Readonly<{ label: string; mono: boolean; phrase: boolean }>;

/** An id as a table shows it when nothing names it: its first eight characters. */
export function shortId(id: string): string {
  return id.length > 14 ? `${id.slice(0, 8)}…` : id;
}

/**
 * A person, an application or a target by its name where the operator may read it, else by the start of its id,
 * marked `mono` so every list shows that id alike (#240). The one rule for "named, or its id".
 */
export function nameOrId(name: string | undefined, id: string): Readonly<{ label: string; mono: boolean }> {
  return name !== undefined ? { label: name, mono: false } : { label: shortId(id), mono: true };
}

function byName(name: string | undefined, id: string): ActorName {
  return { ...nameOrId(name, id), phrase: false };
}

function phrase(label: string): ActorName {
  return { label, mono: false, phrase: true };
}

/**
 * Who acted, the same way in every list: a person by their address, an application by its name, and either by the
 * start of its id where the operator may not read the name (the id is what the audit log filters on, and two people
 * stay two); a person or an application the trail names no id for, a directory through its provisioning token,
 * Clavia itself (a shell command, or something it did on its own: nobody in the dashboard), or someone not signed in
 * (a refused sign-in, an expired link). A person is not always an operator: a sign-in's actor is who signs in.
 */
export function actorName(actor: AuditEvent["actor"], names: ActorNames): ActorName {
  switch (actor.kind) {
    case "person":
      return actor.user_id !== null ? byName(names.users[actor.user_id], actor.user_id) : phrase("A person");
    case "application":
      return actor.client_id !== null
        ? byName(names.clients[actor.client_id], actor.client_id)
        : phrase("An application");
    case "provisioning":
      return phrase("A directory");
    case "system":
      return { label: "Clavia", mono: false, phrase: false };
    case "anonymous":
      return phrase("Someone not signed in");
  }
}

/** Who acted, after "By" in a sentence: "By ada@acme.example", "By a directory", "By Clavia". */
export function byActor(actor: AuditEvent["actor"], names: ActorNames): string {
  const { label, phrase } = actorName(actor, names);

  return `By ${phrase ? `${label.charAt(0).toLowerCase()}${label.slice(1)}` : label}`;
}
