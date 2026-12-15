import "server-only";

import { cache } from "react";

import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/**
 * The role a page is about, read once per request by the layout and its tab: with what it grants and how many people
 * hold it (`user_count`), which its Holders tab and its confirmations say.
 */
export const roleById = cache(async (roleId: string) => {
  const { api } = await signedIn();

  return find(api.roles.get(roleId));
});
