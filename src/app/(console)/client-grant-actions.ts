"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import type { GrantSubject, UserAccess } from "@/core/management/schemas";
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
  subject: z.enum(["client", "user"]),
  scopes: z.array(scope).max(200, "At most 200 scopes."),
});

/**
 * Replace what an application holds on an API: as itself (`client`, a machine application's client grant), or for the
 * people it acts for (`user`, a user grant). Clavia refuses a system API, an application that cannot use that kind of
 * grant and a scope the API does not define; narrowing revokes the tokens the grant stood behind.
 */
export async function setClientGrant(
  clientId: string,
  resourceServerId: string,
  scopes: readonly string[],
  subject: GrantSubject = "client",
): Promise<ActionState> {
  const parsed = parse(grantSchema, { clientId, resourceServerId, subject, scopes: [...new Set(scopes)] });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const grants = parsed.data.subject === "user" ? api.userGrants : api.clientGrants;
    const grant = await grants.set(parsed.data.clientId, parsed.data.resourceServerId, parsed.data.scopes);
    refresh();

    return grant.scopes.length === 0 ? "Access saved, with no scope." : "Access saved.";
  });
}

/** The application may no longer ask the API for anything, as itself or for people; Clavia revokes what stood on it. */
export async function removeClientGrant(
  clientId: string,
  resourceServerId: string,
  subject: GrantSubject = "client",
): Promise<ActionState> {
  const parsed = parse(grantSchema.omit({ scopes: true }), { clientId, resourceServerId, subject });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    const grants = parsed.data.subject === "user" ? api.userGrants : api.clientGrants;
    await grants.remove(parsed.data.clientId, parsed.data.resourceServerId);
    refresh();

    return "Access removed.";
  });
}

const userAccessSchema = z.object({
  resourceServerId: z.string().min(1).max(64),
  access: z.enum(["all", "granted"]),
});

/**
 * Which applications may act for people on an API: every one, or only those holding a user grant there. Switching to
 * `granted` revokes, in Clavia, the tokens held there for people by every other application. Never a system API's.
 */
export async function setUserAccess(resourceServerId: string, access: UserAccess): Promise<ActionState> {
  const parsed = parse(userAccessSchema, { resourceServerId, access });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.resourceServers.update(parsed.data.resourceServerId, { user_access: parsed.data.access });
    refresh();

    return parsed.data.access === "granted"
      ? "Only granted applications may act for people on this API now."
      : "Every application may act for people on this API now.";
  });
}
