import type { AccessTokenFormat } from "@/core/management/schemas";

/**
 * The words an operator reads for each access token format, and the trade-off between them. A plain module, so the
 * forms (client components) and the pages (server components) share it.
 */
export const ACCESS_TOKEN_FORMAT_OPTIONS: readonly { value: AccessTokenFormat; label: string; description: string }[] =
  [
    {
      value: "opaque",
      label: "Opaque",
      description:
        "A reference only Clavia can read: the API asks Clavia what it stands for (introspection), and a revoked token stops working at once.",
    },
    {
      value: "jwt",
      label: "JWT",
      description:
        "A signed JSON Web Token the API checks on its own against Clavia's published keys, with no call to Clavia. A revoked token keeps working at the API until it expires.",
    },
  ];
