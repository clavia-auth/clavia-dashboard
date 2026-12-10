"use server";

import { sessionAccessToken } from "@/server/operator";

/**
 * The operator's own access token, compact, for the Session tool's Reveal: asked for by a click, never rendered
 * with the page. The session is read again here, as for any action: only its holder gets their own token back.
 */
export async function revealAccessToken(): Promise<string> {
  return sessionAccessToken();
}
