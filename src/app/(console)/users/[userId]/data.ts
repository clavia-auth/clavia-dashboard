import "server-only";

import { cache } from "react";

import { isManagementError } from "@/core/management/errors";
import type { Connection, ConnectionStrategy } from "@/core/management/schemas";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The account a user page is about, read once per request by the layout and its tab. */
export const userById = cache(async (userId: string) => {
  const { api } = await signedIn();

  return find(api.users.get(userId));
});

/** What the user's page reads of the account's connection: its kind and the name it shows. */
export type AccountConnection = Pick<Connection, "strategy" | "display_name">;

/**
 * The account's connection, read once per request by the layout and its tab: its kind (`strategy`), which decides
 * whether the account's password is offered (`takesPassword`), and its display name, which the Sign-in card says the
 * person signs in through. Null when the operator's token cannot read connections, or the read fails: the page then
 * offers what Clavia may still refuse, rather than hold or fail on a fact it can do without.
 */
export const accountConnection = cache(async (connection: string): Promise<AccountConnection | null> => {
  const { operator, api } = await signedIn();
  if (!operator.can("read:connections")) return null;
  try {
    const { strategy, display_name } = await api.connections.get(connection);
    return { strategy, display_name };
  } catch (error) {
    if (!isManagementError(error)) throw error;
    return null;
  }
});

/** The kind of the account's connection, or null when it cannot be read (`accountConnection`). */
export async function connectionStrategy(connection: string): Promise<ConnectionStrategy | null> {
  return (await accountConnection(connection))?.strategy ?? null;
}
