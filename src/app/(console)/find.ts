"use server";

import { z } from "zod";

import {
  apiItem,
  applicationItem,
  type FinderGroup,
  type FinderItem,
  isSearchable,
  personItem,
  rankPeople,
  roleItem,
} from "@/core/finder";
import type { ConnectionStrategy } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";

/** At most this many of each kind: the finder is a way in, the section's own list is the way through. */
const EACH = 5;

const query = z.string().max(200);

/**
 * Find anything (⌘K): people by address, applications by name or client ID, APIs by name or audience, roles by
 * name, each searched only when the operator's token can read them, at once. A group whose search fails says so,
 * and the others stand. The pages are matched in the browser, from the navigation.
 */
export async function findAnything(text: unknown): Promise<FinderGroup[]> {
  const parsed = query.safeParse(text);
  if (!parsed.success || !isSearchable(parsed.data)) return [];
  const search = parsed.data.trim();
  const { operator, api } = await signedIn();
  const finder = { can: operator.can.bind(operator), subject: operator.identity.subject };

  const group = async (
    label: FinderGroup["label"],
    allowed: boolean,
    read: () => Promise<readonly FinderItem[]>,
  ): Promise<FinderGroup | null> => {
    if (!allowed) return null;
    try {
      return { label, items: await read() };
    } catch {
      return { label, items: [], failed: true };
    }
  };

  // The kind of each connection, for the people's password link: none known when the operator cannot read them or
  // the read fails, and the link is then offered as on the person's page, Clavia's refusal answering.
  const connectionKinds = async (): Promise<ReadonlyMap<string, ConnectionStrategy>> => {
    if (!operator.can("read:connections")) return new Map();
    try {
      return new Map((await api.connections.list()).map((connection) => [connection.name, connection.strategy]));
    } catch {
      return new Map();
    }
  };

  const groups = await Promise.all([
    group("People", operator.can("read:users"), async () => {
      const [page, strategies] = await Promise.all([api.users.list({ search, perPage: EACH }), connectionKinds()]);
      return rankPeople(page.items, search).map((user) =>
        personItem(user, finder, strategies.get(user.connection) ?? null),
      );
    }),
    group("Applications", operator.can("read:clients"), async () => {
      const page = await api.clients.list({ search, perPage: EACH });
      return page.items.map((client) => applicationItem(client, finder));
    }),
    group("APIs", operator.can("read:resource_servers"), async () => {
      const page = await api.resourceServers.list({ search, perPage: EACH });
      return page.items.map(apiItem);
    }),
    group("Roles", operator.can("read:roles"), async () => {
      const page = await api.roles.list({ search, perPage: EACH });
      return page.items.map(roleItem);
    }),
  ]);

  return groups.filter((found): found is FinderGroup => found !== null && (found.failed || found.items.length > 0));
}
