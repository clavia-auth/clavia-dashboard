import "server-only";

import { decodeToken, type DecodedToken } from "@/core/jwt";
import { sessionAccessToken } from "@/server/operator";

/** The operator's access token, decoded as it stands now: the header and the payload, never the token itself. */
export async function decodedSessionToken(): Promise<DecodedToken> {
  return decodeToken(await sessionAccessToken(), Date.now());
}
