import "server-only";

import { cache } from "react";

import { isManagementError } from "@/core/management/errors";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The role a page is about, read once per request by the layout and its tab. */
export const roleById = cache(async (roleId: string) => {
  const { api } = await signedIn();

  return find(api.roles.get(roleId));
});

/**
 * How many people hold the role, for its Holders tab and what its confirmations say: the total of a one-row page of
 * holders, since the role itself does not carry it. Null when Clavia does not answer, so the page still opens and
 * says "its holders" instead.
 */
export const holderCount = cache(async (roleId: string): Promise<number | null> => {
  const { api } = await signedIn();
  try {
    return (await api.roles.holders(roleId, { perPage: 1 })).total;
  } catch (error) {
    if (isManagementError(error)) {
      return null;
    }
    throw error;
  }
});
