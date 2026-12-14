import type { AuthMethod, Client, ClientType, GrantType } from "@/core/management/schemas";

/**
 * The kinds of application an operator registers, each a coherent starting point Clavia accepts: the client type,
 * how it authenticates, and the grants it uses. The grants and the redirect URIs can be changed afterwards on the
 * application's settings; whether it keeps a secret (its type) and whether it is yours (first-party) cannot.
 */
export const KINDS = {
  web: {
    label: "Regular web application",
    description: "Runs on a server and keeps a secret: a website with a back end. Signs people in with the code flow.",
    type: "confidential",
    authMethod: "client_secret_basic",
    grants: ["authorization_code", "refresh_token"],
    redirects: true,
  },
  spa: {
    label: "Single-page or native app",
    description:
      "Runs in a browser or on a phone, so it cannot keep a secret. Signs people in with the code flow and PKCE.",
    type: "public",
    authMethod: "none",
    grants: ["authorization_code", "refresh_token"],
    redirects: true,
  },
  machine: {
    label: "Machine to machine",
    description: "A service calling an API as itself, with no person signing in: the client credentials grant.",
    type: "confidential",
    authMethod: "client_secret_basic",
    grants: ["client_credentials"],
    redirects: false,
  },
  device: {
    label: "Device or command line",
    description: "Has no browser of its own, as a TV or a terminal: the person approves it on another screen.",
    type: "public",
    authMethod: "none",
    grants: ["urn:ietf:params:oauth:grant-type:device_code", "refresh_token"],
    redirects: false,
  },
} as const satisfies Record<
  string,
  {
    label: string;
    description: string;
    type: ClientType;
    authMethod: AuthMethod;
    grants: readonly GrantType[];
    redirects: boolean;
  }
>;

export type Kind = keyof typeof KINDS;

export const KIND_NAMES = Object.keys(KINDS) as [Kind, ...Kind[]];

/**
 * Which kind an application is, read from what it does now: one that signs people in on another screen is a device's,
 * one that signs them in through a browser is a web application when it keeps a secret and a single-page or native
 * one when it cannot, and one that only acts as itself is a machine's. Null for one that holds no grant at all.
 */
export function kindOf(client: Pick<Client, "client_type" | "grant_types">): Kind | null {
  const grants = client.grant_types;
  if (grants.includes("urn:ietf:params:oauth:grant-type:device_code")) return "device";
  if (grants.includes("authorization_code")) return client.client_type === "confidential" ? "web" : "spa";
  if (grants.includes("client_credentials")) return "machine";

  return null;
}

/** The order the grants are listed in, people's first. */
export const GRANTS = [
  "authorization_code",
  "refresh_token",
  "client_credentials",
  "urn:ietf:params:oauth:grant-type:device_code",
] as const satisfies readonly GrantType[];

export const GRANT_LABELS: Readonly<Record<GrantType, string>> = {
  authorization_code: "Authorization code",
  refresh_token: "Refresh token",
  client_credentials: "Client credentials",
  "urn:ietf:params:oauth:grant-type:device_code": "Device code",
};

/** What each grant lets the application do, in a few words. */
export const GRANT_HELP: Readonly<Record<GrantType, string>> = {
  authorization_code: "Sign people in through the browser.",
  refresh_token: "Keep them signed in. Needs the authorization code or the device code beside it.",
  client_credentials: "Act as itself, on the APIs it is granted.",
  "urn:ietf:params:oauth:grant-type:device_code": "Sign people in on another screen (RFC 8628).",
};

/**
 * Why an application cannot hold a grant, whatever else it holds, or null when it may. Both follow from what cannot
 * change once it is made: a public application proves nothing about itself, so it cannot act as itself (RFC 6749
 * §4.4); and a device code is approved by whoever types its user code, so Clavia keeps that grant to the operator's
 * own applications.
 */
export function grantUnavailable(
  grant: GrantType,
  client: Pick<Client, "client_type" | "is_first_party">,
): string | null {
  if (grant === "client_credentials" && client.client_type !== "confidential") {
    return "Only a confidential application can act as itself: it proves who it is with its secret.";
  }
  if (grant === "urn:ietf:params:oauth:grant-type:device_code" && !client.is_first_party) {
    return "Only your own (first-party) applications may sign people in on another screen.";
  }

  return null;
}
