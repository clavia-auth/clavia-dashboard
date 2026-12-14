import "server-only";

import { cache } from "react";

import { applicationsOffering } from "@/core/connections";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

/** The sign-in method a page is about, read once per request by the layout and its tab. */
export const connectionByName = cache(async (name: string) => {
  const { api } = await signedIn();

  return find(api.connections.get(name));
});

/**
 * The applications that offer the sign-in method from their own list, read once per request by the layout (for the
 * Switch off confirmation) and the Settings tab. Null when the operator's roles do not grant `read:clients`: the
 * pages then say nothing of the applications rather than "none". `complete` is false past five hundred applications.
 */
export const applicationsOf = cache(async (name: string) => {
  const { operator, api } = await signedIn();
  if (!operator.can("read:clients")) return null;
  const clients = await everyPage((page, perPage) => api.clients.list({ page, perPage }));

  return { items: applicationsOffering(clients.items, name), complete: clients.complete };
});

/**
 * The instant the request is rendered at, once per request: what an expiry is counted from (a token's, a
 * certificate's), the same for every row of the page.
 */
export const renderedAt = cache(() => Date.now());
