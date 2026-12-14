"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { type ActionState, parse, perform } from "@/server/actions";

const permissionsSchema = z
  .array(
    z.object({
      value: z
        .string()
        .trim()
        .min(1, "Every permission needs a value.")
        .max(280)
        .regex(/^[\x21\x23-\x5B\x5D-\x7E]+$/, "A permission is one word of visible characters, such as read:items."),
      description: z.string().trim().max(500),
    }),
  )
  .max(200)
  .refine((permissions) => new Set(permissions.map((permission) => permission.value)).size === permissions.length, {
    message: "Each value appears once.",
  });

/**
 * Replace the API's permissions with the table's rows. A permission removed leaves every role and grant that held it
 * (Clavia keeps a grant's scope, which no token carries any more); one kept is untouched, whatever else changes.
 */
export async function savePermissions(
  apiId: string,
  permissions: { value: string; description: string }[],
): Promise<ActionState> {
  const parsed = parse(permissionsSchema, permissions);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.resourceServers.update(apiId, { permissions: parsed.data });
    refresh();

    return "Permissions saved.";
  });
}
