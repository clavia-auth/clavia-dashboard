import "server-only";

import { cache } from "react";

import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The tenant a page is about, read once per request by its metadata and its page. */
export const tenantById = cache(async (tenantId: string) => {
  const { api } = await signedIn();

  return find(api.tenants.get(tenantId));
});
