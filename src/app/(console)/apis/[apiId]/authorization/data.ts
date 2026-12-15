import "server-only";

import { cache } from "react";

import { idsToName, inParts, MAX_IDS, type NamedKind } from "@/core/authorization/subjects";
import type { Client, RelationshipSubject, ResourceServerAuthorization } from "@/core/management/schemas";
import { isManagementError } from "@/core/management/errors";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { orNull } from "../data";

/** The API's authorization, read once per request by the layout and its tabs; null when it was never set up. */
export const authorizationOf = cache(async (apiId: string): Promise<ResourceServerAuthorization | null> => {
  const { api } = await signedIn();

  return load(
    api.authorization.get(apiId).catch((error: unknown) => {
      if (isManagementError(error, "not_found")) {
        return null;
      }
      throw error;
    }),
  );
});

/**
 * What a read from the decision engine came to. The engine's own refusals are the page's to
 * explain, not an error: the API has no store, the server names no engine, or the engine does not
 * answer now. A refused query (a page token, an object) is the form's to show.
 */
export type EngineRead<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{ ok: false; reason: "no_store" | "no_engine" | "unavailable" | "refused"; message: string }>;

export async function fromEngine<T>(read: Promise<T>): Promise<EngineRead<T>> {
  try {
    return { ok: true, value: await read };
  } catch (error) {
    if (isManagementError(error, "not_found")) {
      return { ok: false, reason: "no_store", message: "The API has no store: authorization was never turned on." };
    }
    if (isManagementError(error, "conflict")) {
      return { ok: false, reason: "no_engine", message: error.message };
    }
    if (isManagementError(error, "service_unavailable")) {
      return {
        ok: false,
        reason: "unavailable",
        message: "The decision engine does not answer now. Nothing is shown rather than a guess: try again later.",
      };
    }
    if (isManagementError(error, "invalid")) {
      return { ok: false, reason: "refused", message: error.fields[0]?.detail ?? error.message };
    }
    // An ended session, a step-up, or anything else: as every page read.
    return load(Promise.reject(error));
  }
}

/**
 * The applications that can speak for an API: first-party machine clients, which ask for
 * decisions with the client credentials grant. Read whole, a hundred at a time.
 */
export const machineClients = cache(async (): Promise<Client[]> => {
  const { api } = await signedIn();
  const found: Client[] = [];
  for (let page = 1; page <= 20; page++) {
    const { items, total, per_page } = await load(api.clients.list({ page, perPage: 100 }));
    found.push(...items);
    if (page * per_page >= total) {
      break;
    }
  }

  return found.filter(
    (client) =>
      client.is_first_party &&
      client.client_type === "confidential" &&
      client.grant_types.includes("client_credentials"),
  );
});

/**
 * The names of the people, applications and roles a page of relationships names, by `type:id`, where the operator's
 * roles let the dashboard read them (`read:users`, `read:clients`, `read:roles`): one list read by `ids` per kind, a
 * hundred ids at most each (a page holds fifty relationships), all at once. A subject that is not found (Clavia leaves
 * an unknown id out), whose id is not in its kind's form, or that the operator may not read, has no name, and is shown
 * as written; so is every subject of a kind whose read Clavia refused.
 *
 * The types come from what an API wrote, so they are only ever compared with the three Clavia knows (a `Map`, never an
 * object's keys: a type named `constructor` or `__proto__` must reach nothing), a name is kept only if it is text, and
 * only for an id that was asked for.
 */
export async function subjectNames(subjects: readonly RelationshipSubject[]): Promise<ReadonlyMap<string, string>> {
  const { operator, api } = await signedIn();
  const readers = new Map<NamedKind, (ids: string[]) => Promise<readonly Named[]>>();
  if (operator.can("read:users")) {
    readers.set("user", async (ids) =>
      named(await orNull(api.users.list({ ids, perPage: MAX_IDS })), (user) => [user.id, user.name ?? user.email]),
    );
  }
  if (operator.can("read:clients")) {
    readers.set("client", async (ids) =>
      named(await orNull(api.clients.list({ ids, perPage: MAX_IDS })), (client) => [client.client_id, client.name]),
    );
  }
  if (operator.can("read:roles")) {
    readers.set("role", async (ids) =>
      named(await orNull(api.roles.list({ ids, perPage: MAX_IDS })), (role) => [role.id, role.name]),
    );
  }

  const reads: Promise<readonly [NamedKind, ReadonlySet<string>, readonly Named[]]>[] = [];
  for (const [kind, ids] of idsToName(subjects)) {
    const read = readers.get(kind);
    if (read !== undefined) {
      for (const part of inParts(ids)) {
        reads.push(read(part).then((found) => [kind, new Set(part), found] as const));
      }
    }
  }
  const names = new Map<string, string>();
  for (const [kind, asked, found] of await Promise.all(reads)) {
    for (const [id, name] of found) {
      if (asked.has(id) && typeof name === "string" && name !== "") {
        names.set(`${kind}:${id}`, name);
      }
    }
  }

  return names;
}

/** An id and what Clavia gave as its name, which is only kept if it is text. */
type Named = readonly [id: string, name: unknown];

/** A page's items as `[id, name]`; none where Clavia refused the read. */
function named<T>(page: Readonly<{ items: readonly T[] }> | null, entry: (item: T) => Named): readonly Named[] {
  return page?.items.map(entry) ?? [];
}
