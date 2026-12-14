"use server";

import type { ClaimMapping } from "@/core/management/schemas";
import type { ActionState } from "@/server/actions";
import { saveClaims } from "@/server/claims";

/** Replace the API's custom claims with the table's rows. */
export async function saveApiClaims(apiId: string, drafts: unknown): Promise<ActionState> {
  return saveClaims(drafts, false, (api, claims) =>
    api.resourceServers.update(apiId, { claims: claims as ClaimMapping[] }),
  );
}
