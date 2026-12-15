"use server";

import { changedMeanwhile } from "@/core/changed-meanwhile";
import type { ApplicationClaimMapping } from "@/core/management/schemas";
import type { ActionState } from "@/server/actions";
import { saveClaims } from "@/server/claims";

/** Replace the application's custom claims with the table's rows: the one field sent, Clavia keeping the rest. */
export async function saveApplicationClaims(clientId: string, drafts: unknown): Promise<ActionState> {
  return saveClaims(
    drafts,
    true,
    (api, claims) => api.clients.update(clientId, { claims: claims as ApplicationClaimMapping[] }),
    { changed: changedMeanwhile("application") },
  );
}
