import type { AccessTokenFormat } from "@/core/management/schemas";

/**
 * Every value of `access_token_format`: how an API's access tokens are issued. Opaque, the default, is a reference
 * the API looks up at introspection (RFC 7662); a JWT (RFC 9068) is checked by the API itself against Clavia's keys.
 */
export const ACCESS_TOKEN_FORMATS = ["opaque", "jwt"] as const satisfies readonly AccessTokenFormat[];
