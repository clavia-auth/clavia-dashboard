import type { RelationshipSubject } from "@/core/management/schemas";

/**
 * The kinds of subject Clavia can name: a person (`user:<id>`), an application (`client:<id>`) and a role
 * (`role:<id>#member`), each read by its list's `ids` (Clavia's guide, "Several by id").
 */
export const NAMED_KINDS = ["user", "client", "role"] as const;
export type NamedKind = (typeof NAMED_KINDS)[number];

/** How many ids one list takes at once: Clavia refuses more (`400` at `ids`). */
export const MAX_IDS = 100;

/**
 * The form of each kind's ids, as the lists' `ids` hold them: a user's UUID, a client id (visible ASCII without a
 * colon, at most 64 characters) and a role's `rol_…`. An id in any other form names nothing Clavia knows, and sending
 * it would have the whole list refused, so it is never sent. A `Map`, never an object's keys: the types come from what
 * an API wrote, and one named `constructor` or `__proto__` must reach nothing.
 */
const ID_FORMS: ReadonlyMap<string, RegExp> = new Map<NamedKind, RegExp>([
  ["user", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["client", /^[\x21-\x39\x3B-\x7E]{1,64}$/],
  ["role", /^rol_[A-Za-z0-9]{16}$/],
]);

/**
 * The ids a page of relationships names, by kind: each once, in its kind's form, never the wildcard `*`, in the order
 * they first appear. A subject of any other type is left out: it is shown as written.
 */
export function idsToName(subjects: readonly RelationshipSubject[]): ReadonlyMap<NamedKind, readonly string[]> {
  const wanted = new Map<NamedKind, Set<string>>();
  for (const subject of subjects) {
    const form = ID_FORMS.get(subject.type);
    if (form === undefined || subject.id === "*" || !form.test(subject.id)) {
      continue;
    }
    const kind = subject.type as NamedKind;
    const ids = wanted.get(kind) ?? new Set<string>();
    ids.add(subject.id);
    wanted.set(kind, ids);
  }

  return new Map([...wanted].map(([kind, ids]) => [kind, [...ids]]));
}

/** The ids in parts a list takes at once, {@link MAX_IDS} at most each. */
export function inParts(ids: readonly string[], size = MAX_IDS): string[][] {
  const parts: string[][] = [];
  for (let start = 0; start < ids.length; start += size) {
    parts.push(ids.slice(start, start + size));
  }

  return parts;
}
