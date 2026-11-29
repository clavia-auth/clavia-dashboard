import { clavia } from "@/server/container";

/**
 * Signing in and out, served by `@clavia-auth/next` on `@clavia-auth/core` (clavia's `docs/design/sdks.md` §5):
 *
 * - `GET /auth/sign-in?return_to=…&acr_values=…` sends the browser to Clavia, with PKCE and a pushed request;
 *   `acr_values` is a step-up, the level the Management API asked for (RFC 9470).
 * - `GET /auth/callback` completes it: the code is redeemed here, the tokens stay here, and the browser gets a
 *   session cookie holding an opaque handle.
 * - `POST /auth/sign-out`, from the dashboard's own pages only, ends the session, gives its refresh token back
 *   and sends the browser through Clavia's logout endpoint to the signed-out page.
 * - `POST /auth/backchannel-logout`, where Clavia posts a logout token when a session it signed an operator in
 *   ends anywhere (OpenID Connect Back-Channel Logout 1.0): theirs here end too.
 *
 * Read at the first request, not when the module loads: `next build` loads it, without the dashboard's settings.
 */
export function GET(request: Request): Promise<Response> {
  return clavia().routes().GET(request);
}

export function POST(request: Request): Promise<Response> {
  return clavia().routes().POST(request);
}
