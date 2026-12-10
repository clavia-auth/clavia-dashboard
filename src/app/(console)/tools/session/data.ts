import "server-only";

import { unstable_rethrow } from "next/navigation";

import { decodeToken, type DecodedToken } from "@/core/jwt";
import type { ResourceServer } from "@/core/management/schemas";
import { config } from "@/server/config";
import { sessionAccessToken, signedIn } from "@/server/operator";

/** The operator's access token, decoded as it stands now: the header and the payload, never the token itself. */
export async function decodedSessionToken(): Promise<DecodedToken> {
  return decodeToken(await sessionAccessToken(), Date.now());
}

/** The Management API as Clavia registers it: where its settings are, and the form of the tokens it issues. */
export type ManagementApiSettings = Readonly<{ id: string; format: ResourceServer["access_token_format"] }>;

/**
 * The Management API's registration, found by the identifier this dashboard asks tokens for; null when the
 * operator may not read APIs or Clavia does not answer, for the page says what it can without it.
 */
export async function managementApiSettings(): Promise<ManagementApiSettings | null> {
  const { operator, api } = await signedIn();
  if (!operator.can("read:resource_servers")) {
    return null;
  }
  const identifier = config().managementApi.href;
  try {
    const { items } = await api.resourceServers.list({ search: identifier, perPage: 100 });
    const found = items.find((item) => item.identifier === identifier);

    return found === undefined ? null : { id: found.id, format: found.access_token_format };
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}
