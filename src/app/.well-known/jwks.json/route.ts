import { clientPublicKeys } from "@clavia-auth/core";

import { config } from "@/server/config";

/**
 * `GET /dashboard/.well-known/jwks.json`: the public half of the dashboard's key (`DASHBOARD_CLIENT_KEY`), as a JWK
 * Set (RFC 7517 §5), where Clavia's `CLAVIA_DASHBOARD_JWKS_URI` names it. Every tenant's `clavia-dashboard` client
 * authenticates by this key (`private_key_jwt`), so Clavia reads it to check the dashboard's assertions. Public, and
 * served on every host the dashboard answers; nothing private is in it (`clientPublicKeys`). `404` without a key.
 */
export function GET(): Response {
  const key = config().clientKey;
  if (key === null) {
    return new Response("Not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json(clientPublicKeys(key), {
    headers: { "Content-Type": "application/jwk-set+json", "Cache-Control": "public, max-age=300" },
  });
}
