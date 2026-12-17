import "server-only";

import { cache } from "react";

import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

/** The render's clock, read once per request: how long a domain's record has been missing, and when it lapses. */
export const renderedAt = cache(() => Date.now());

/** The custom domain a page is about, read once per request by its metadata and its page. */
export const customDomainById = cache(async (customDomainId: string) => {
  const { api } = await signedIn();

  return find(api.customDomains.get(customDomainId));
});
