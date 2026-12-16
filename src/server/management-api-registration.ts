import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import type { MfaPolicy, ResourceServer } from "@/core/management/schemas";

import { load } from "./load";
import { signedIn } from "./operator";
import { site } from "./site";

/** The Management API as Clavia registers it: where its settings are, the tokens it takes and whom it lets in. */
export type ManagementApiRegistration = Readonly<{
  id: string;
  format: ResourceServer["access_token_format"];
  mfaPolicy: MfaPolicy;
}>;

/**
 * The Management API's registration, found by the identifier this dashboard asks tokens for, read once per request;
 * null when the operator may not read APIs or Clavia does not answer, for the pages that quote it (the overview's
 * posture, Your session) say what they can without it.
 */
export const managementApiRegistration = cache(async (): Promise<ManagementApiRegistration | null> => {
  const { operator, api } = await signedIn();
  if (!operator.can("read:resource_servers")) {
    return null;
  }
  const identifier = (await site()).managementApi.href;
  try {
    const { items } = await load(api.resourceServers.list({ search: identifier, perPage: 100 }));
    const found = items.find((item) => item.identifier === identifier);

    return found === undefined
      ? null
      : { id: found.id, format: found.access_token_format, mfaPolicy: found.mfa_policy };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
});
