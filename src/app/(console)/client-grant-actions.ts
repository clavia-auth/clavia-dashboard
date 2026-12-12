"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { type ActionState, parse, perform } from "@/server/actions";

/** A scope token (RFC 6749 §3.3), as the contract's `ClientGrantInput` takes it. */
const scope = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[!#-[\]-~]+$/, "Not a scope.");

const grantSchema = z.object({
  clientId: z.string().min(1).max(64),
  resourceServerId: z.string().min(1).max(64),
  scopes: z.array(scope).max(200, "At most 200 scopes."),
});

/**
 * What a machine application may ask an API for, as itself, replacing what it held there. Clavia refuses a system API,
 * an application without the client credentials grant and a scope the API does not define; narrowing revokes the
 * tokens it holds there.
 */
export async function setClientGrant(
  clientId: string,
  resourceServerId: string,
  scopes: readonly string[],
): Promise<ActionState> {
  const parsed = parse(grantSchema, { clientId, resourceServerId, scopes: [...new Set(scopes)] });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const grant = await api.clientGrants.set(parsed.data.clientId, parsed.data.resourceServerId, parsed.data.scopes);
    refresh();

    return grant.scopes.length === 0 ? "Access saved, with no scope." : "Access saved.";
  });
}

/** The application may no longer ask the API for anything; Clavia revokes the tokens it holds there. */
export async function removeClientGrant(clientId: string, resourceServerId: string): Promise<ActionState> {
  const parsed = parse(grantSchema.omit({ scopes: true }), { clientId, resourceServerId });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clientGrants.remove(parsed.data.clientId, parsed.data.resourceServerId);
    refresh();

    return "Access removed.";
  });
}
