"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { type ActionState, parse, perform } from "@/server/actions";

const methodsSchema = z.object({
  clientId: z.string().min(1).max(64),
  connections: z.array(z.string().min(1).max(64)).max(100),
});

/**
 * The sign-in methods the application offers, replaced whole: its sign-in page offers these and no others, and a
 * session made another way does not count for it. Clavia refuses a name it does not know.
 */
export async function saveSignInMethods(clientId: string, connections: readonly string[]): Promise<ActionState> {
  const parsed = parse(methodsSchema, { clientId, connections: [...new Set(connections)] });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.replaceConnections(parsed.data.clientId, parsed.data.connections);
    refresh();

    return parsed.data.connections.length === 0
      ? "Saved. It offers no sign-in method now: nobody can sign in to it."
      : "Sign-in methods saved.";
  });
}
