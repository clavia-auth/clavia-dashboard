import "server-only";

import { cache } from "react";

import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The organization a page is about, read once per request by its layout, metadata and tabs. */
export const organizationById = cache(async (organizationId: string) => {
  const { api } = await signedIn();

  return find(api.organizations.get(organizationId));
});
