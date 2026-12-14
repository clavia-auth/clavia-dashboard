import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import type { ProviderMetadata } from "@/core/endpoints";

import { providerMetadata } from "./container";

/**
 * Clavia's discovery document for a page that only quotes an address from it (the key set, the registration
 * endpoint), read once per request; null when it cannot be read, and the page then says so instead of the address.
 */
export const discovery = cache(async (): Promise<ProviderMetadata | null> => {
  try {
    return await providerMetadata();
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
