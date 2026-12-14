/** Clavia's discovery document, as it was published: names and values this code does not control. */
export type ProviderMetadata = Readonly<Record<string, unknown>>;

/** A specification, named as it is cited, and where it is published (null when it is not public). */
export type Spec = Readonly<{ label: string; url: string | null }>;

export type Endpoint = Readonly<{
  name: string;
  /** Absolute, with its host: what an application is configured with. */
  url: string;
  /** The specifications that define it. */
  specs: readonly Spec[];
}>;

export type EndpointGroup = Readonly<{ title: string; description: string; endpoints: readonly Endpoint[] }>;

export type Capability = Readonly<{ name: string; values: readonly string[] }>;

export type EndpointsOverview = Readonly<{
  groups: readonly EndpointGroup[];
  capabilities: readonly Capability[];
  /** False when discovery could not be read: only what is derived from the settings is listed. */
  discovered: boolean;
}>;

const rfc = (number: number, section?: number | string): Spec => ({
  label: section === undefined ? `RFC ${number}` : `RFC ${number} §${section}`,
  url: `https://www.rfc-editor.org/rfc/rfc${number}${section === undefined ? "" : `#section-${section}`}`,
});

const OIDC = "https://openid.net/specs";
const CORE = (section: string, anchor = ""): Spec => ({
  label: `OpenID Connect Core §${section}`,
  url: `${OIDC}/openid-connect-core-1_0.html${anchor}`,
});
const DISCOVERY = (section: string, anchor = ""): Spec => ({
  label: `OpenID Connect Discovery §${section}`,
  url: `${OIDC}/openid-connect-discovery-1_0.html${anchor}`,
});
const LOGOUT: Spec = {
  label: "OpenID Connect RP-Initiated Logout 1.0",
  url: `${OIDC}/openid-connect-rpinitiated-1_0.html`,
};

/** What the provider's metadata names, in the order an integrator reaches for them. */
const PROVIDER_ENDPOINTS: readonly (readonly [key: string, name: string, specs: readonly Spec[]])[] = [
  ["authorization_endpoint", "Authorization", [rfc(6749, "3.1")]],
  ["token_endpoint", "Token", [rfc(6749, "3.2")]],
  ["pushed_authorization_request_endpoint", "Pushed requests", [rfc(9126)]],
  ["jwks_uri", "Key set", [rfc(7517), DISCOVERY("3", "#ProviderMetadata")]],
  ["userinfo_endpoint", "Userinfo", [CORE("5.3", "#UserInfo")]],
  ["introspection_endpoint", "Introspection", [rfc(7662)]],
  ["revocation_endpoint", "Revocation", [rfc(7009)]],
  ["device_authorization_endpoint", "Device authorization", [rfc(8628)]],
  ["end_session_endpoint", "End session", [LOGOUT]],
  ["registration_endpoint", "Client registration", [rfc(7591), rfc(7592)]],
];

/** What Clavia supports, as its discovery document states it. */
const CAPABILITIES: readonly (readonly [key: string, name: string])[] = [
  ["grant_types_supported", "Grant types"],
  ["code_challenge_methods_supported", "PKCE"],
  ["token_endpoint_auth_methods_supported", "Client authentication"],
  ["id_token_signing_alg_values_supported", "Token signing"],
  ["dpop_signing_alg_values_supported", "DPoP"],
];

/** The Management API's published reference (Clavia's `docs/RELEASING.md` §6), its root following the newest release. */
const MANAGEMENT_REFERENCE: Spec = { label: "OpenAPI", url: "https://clavia-auth.github.io/clavia/" };
const SCIM: Spec = rfc(7644);
const AUTHZEN: Spec = { label: "AuthZEN", url: "https://openid.net/specs/authorization-api-1_0.html" };

/**
 * Every address an integrator needs, with its host: the issuer and its discovery document first, which is all most
 * libraries need; the endpoints the document names; then what Clavia serves on the Management API's host: the
 * Management API itself, SCIM (`/scim/v2`, as Clavia hands it out with each provisioning token) and, where Clavia
 * registered it (`authorizationApi`), the Authorization API (`/access/v1`). What the document names is shown as
 * published; a value that is not an http(s) URL is left out rather than shown as an address.
 */
export function endpointsOverview(
  settings: Readonly<{ issuer: URL; managementApi: URL }>,
  metadata: ProviderMetadata | null,
  authorizationApi = false,
): EndpointsOverview {
  const issuer = settings.issuer.href.replace(/\/+$/, "");
  const published = metadata ?? {};
  const management = settings.managementApi.origin;

  const start: Endpoint[] = [
    { name: "Issuer", url: issuer, specs: [CORE("2", "#IDToken"), rfc(8414, 2)] },
    {
      name: "Discovery",
      url: `${issuer}/.well-known/openid-configuration`,
      specs: [DISCOVERY("4", "#ProviderConfig")],
    },
  ];

  const provider = PROVIDER_ENDPOINTS.flatMap(([key, name, specs]): Endpoint[] => {
    const url = httpUrl(published[key]);

    return url === null ? [] : [{ name, url, specs }];
  });

  const groups: EndpointGroup[] = [
    {
      title: "Start here",
      description: "Give an application the issuer: it reads everything else from the discovery document.",
      endpoints: start,
    },
    {
      title: "OAuth 2.1 and OpenID Connect",
      description: "What Clavia serves, as its discovery document publishes it.",
      endpoints: provider,
    },
    {
      title: "Management",
      description: "What Clavia serves on the Management API's host, for this dashboard, directories and your APIs.",
      endpoints: [
        { name: "Management API", url: settings.managementApi.href, specs: [MANAGEMENT_REFERENCE] },
        { name: "SCIM", url: `${management}/scim/v2`, specs: [SCIM] },
        ...(authorizationApi ? [{ name: "Authorization API", url: `${management}/access/v1`, specs: [AUTHZEN] }] : []),
      ],
    },
  ];

  const capabilities = CAPABILITIES.flatMap(([key, name]): Capability[] => {
    const values = strings(published[key]);

    return values.length === 0 ? [] : [{ name, values }];
  });

  return { groups, capabilities, discovered: metadata !== null };
}

/** The Authorization API's audience: Clavia registers it on the Management API's host when fine-grained authorization is on. */
export function authorizationApiAudience(managementApi: URL): string {
  return `${managementApi.origin}/access`;
}

/** One address the discovery document publishes, as an http(s) URL, or null when it names none or the document is unread. */
export function publishedUrl(metadata: ProviderMetadata | null, key: string): string | null {
  return metadata === null ? null : httpUrl(metadata[key]);
}

function httpUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const url = new URL(value);

    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
