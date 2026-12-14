import "server-only";

import { cache } from "react";

import { isManagementError } from "@/core/management/errors";
import type { ConnectionStrategy } from "@/core/management/schemas";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The account a user page is about, read once per request by the layout and its tab. */
export const userById = cache(async (userId: string) => {
  const { api } = await signedIn();

  return find(api.users.get(userId));
});

/**
 * The kind of the account's connection (`strategy`), read once per request by the layout and its tab: whether the
 * account is in a pool, which decides whether its password is offered (`takesPassword`). Null when the operator's
 * token cannot read connections, or the read fails: the page then offers what Clavia may still refuse, rather than
 * hold or fail on a fact it can do without.
 */
export const connectionStrategy = cache(async (connection: string): Promise<ConnectionStrategy | null> => {
  const { operator, api } = await signedIn();
  if (!operator.can("read:connections")) return null;
  try {
    return (await api.connections.get(connection)).strategy;
  } catch (error) {
    if (!isManagementError(error)) throw error;
    return null;
  }
});
