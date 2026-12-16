import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Verbatim } from "@/components/clavia";
import { HIDDEN_TOKEN, RevealToken } from "@/components/tools/reveal-token";
import { TokenInspector } from "@/components/tools/token-inspector";
import { DecodedParts } from "@/components/tools/token-parts";
import { decodeToken, typeMeaning } from "@/core/jwt";

import { renderWhole } from "../support/render";

const NOW = Date.parse("2026-12-13T09:30:00Z");

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** A compact token, its signature made up: nothing here verifies one. */
const jwt = (header: object, payload: object) => `${encode(header)}.${encode(payload)}.c2lnbmF0dXJlLW5vdC1yZWFs`;

const parts = (decoded: Parameters<typeof DecodedParts>[0]["decoded"]) =>
  renderToStaticMarkup(<DecodedParts decoded={decoded} />);

const ACCESS_TOKEN = jwt(
  { alg: "ES256", typ: "at+jwt", kid: "Hq8dT5c0" },
  {
    iss: "https://auth.acme.example",
    sub: "3f2a91c0",
    aud: "https://management.acme.example/api/v1",
    exp: NOW / 1000 + 41 * 60,
    scope: "read:users update:users",
  },
);

const state = vi.hoisted(() => ({
  scopes: [] as string[],
  amr: ["hwk", "mfa"] as string[],
  token: "",
  metadata: null as Record<string, unknown> | null,
  api: {} as Record<string, unknown>,
  registration: null as null | { id: string; format: string; mfaPolicy: string },
  redirected: [] as string[],
}));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: {
      can: (scope: string) => state.scopes.includes(scope),
      displayName: "Ada Lovelace",
      identity: { subject: "3f2a91c0-77aa-4b1e-9d3c-5f0e1a2b91c0", name: "Ada Lovelace", email: "ada@acme.example" },
      scopes: state.scopes,
    },
    api: state.api,
    amr: state.amr,
    signedInAt: NOW - 3600_000,
  }),
  sessionAccessToken: async () => state.token,
}));
vi.mock("@/server/load", () => ({ load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/discovery", () => ({ discovery: async () => state.metadata }));
vi.mock("@/server/config", () => ({
  config: () => ({
    environment: "Production",
    issuer: new URL("https://auth.acme.example"),
    managementApi: new URL("https://management.acme.example/api/v1"),
  }),
}));
// The tenant the request is for: the system tenant, as these settings describe it.
vi.mock("@/server/site", () => ({
  site: () =>
    Promise.resolve({
      environment: "Production",
      issuer: new URL("https://auth.acme.example"),
      managementApi: new URL("https://management.acme.example/api/v1"),
    }),
}));
vi.mock("@/server/management-api-registration", () => ({ managementApiRegistration: async () => state.registration }));
vi.mock("next/navigation", () => ({
  unstable_rethrow: () => {},
  notFound: () => {},
  redirect: () => {},
  permanentRedirect: (path: string) => {
    state.redirected.push(path);
  },
}));

const { default: EndpointsPage } = await import("@/app/(console)/endpoints/page");
const { default: TokenInspectorPage } = await import("@/app/(console)/tools/token-inspector/page");
const { default: SessionPage } = await import("@/app/(console)/tools/session/page");
const { revealAccessToken } = await import("@/app/(console)/tools/session/actions");
const { default: TrySignInPage } = await import("@/app/(console)/tools/try-sign-in/page");
const { default: OldJwtPage } = await import("@/app/(console)/tools/jwt/page");
const { default: OldAuthorizationRequestPage } = await import("@/app/(console)/tools/authorization-request/page");

const METADATA = {
  issuer: "https://auth.acme.example",
  authorization_endpoint: "https://auth.acme.example/oauth2/authorize",
  token_endpoint: "https://auth.acme.example/oauth2/token",
  pushed_authorization_request_endpoint: "https://auth.acme.example/oauth2/par",
  jwks_uri: "https://auth.acme.example/.well-known/jwks.json",
  grant_types_supported: ["authorization_code", "refresh_token"],
  code_challenge_methods_supported: ["S256"],
  dpop_signing_alg_values_supported: ["ES256", "Ed25519"],
  scopes_supported: ["openid", "profile", "email", "offline_access"],
  prompt_values_supported: ["none", "login", "consent"],
  acr_values_supported: ["http://schemas.openid.net/pape/policies/2007/06/multi-factor", "phr"],
};

const REPORTS = {
  client_id: "acme-reports",
  name: "Acme Reports",
  grant_types: ["authorization_code", "refresh_token"],
  redirect_uris: ["https://reports.acme.example/callback"],
  token_endpoint_auth_method: "client_secret_basic",
  require_pushed_authorization_requests: false,
  dpop_bound_access_tokens: false,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  state.scopes = ["read:users", "read:clients", "read:resource_servers", "update:users", "read:roles", "read:webhooks"];
  state.amr = ["hwk", "mfa"];
  state.token = ACCESS_TOKEN;
  state.metadata = METADATA;
  state.registration = { id: "rs_management", format: "jwt", mfaPolicy: "required" };
  state.api = {
    resourceServers: {
      list: async () => ({
        items: [
          {
            identifier: "https://management.acme.example/access",
            name: "Authorization API",
            permissions: [],
          },
          {
            identifier: "https://api.acme.example/reports",
            name: "Reports API",
            permissions: [{ value: "read:reports", description: "Read reports" }],
          },
        ],
        total: 2,
        page: 1,
        per_page: 100,
      }),
    },
    clients: {
      list: async () => ({ items: [REPORTS], total: 1, page: 1, per_page: 100 }),
      get: async () => REPORTS,
    },
  };
});

afterEach(() => {
  vi.useRealTimers();
});

/** A value as Verbatim prints it: hyphens kept with the character after them. */
const verbatim = (value: string) => renderToStaticMarkup(<Verbatim value={value} />);

describe("Endpoints", () => {
  it("starts with the issuer and its discovery document, then the endpoints and the management host's", async () => {
    const markup = await renderWhole(await EndpointsPage());

    expect(markup).toContain('<h1 class="cl-head-title">Endpoints</h1>');
    expect(markup).toMatch(
      /<h2 class="cl-card-title">Start here<\/h2>[\s\S]*<dt>Issuer<\/dt><dd>[\s\S]*https:\/\/auth\.acme\.example</,
    );
    expect(markup.indexOf("Start here")).toBeLessThan(markup.indexOf("OAuth 2.1 and OpenID Connect"));
    expect(markup).toContain(verbatim("https://auth.acme.example/.well-known/openid-configuration"));
    expect(markup).toContain("https://auth.acme.example/oauth2/par");
    expect(markup).toContain(">RFC 9126<");
    expect(markup).toContain("https://management.acme.example/scim/v2");
    expect(markup).toContain("https://management.acme.example/access/v1");
    expect(markup).toContain('<span class="cl-badge cl-badge-mono">Ed25519</span>');
    expect(markup).not.toContain("could not be read");
  });

  it("leaves out the Authorization API where Clavia registered none, and says when discovery cannot be read", async () => {
    state.metadata = null;
    state.api.resourceServers = { list: async () => ({ items: [], total: 0, page: 1, per_page: 100 }) };
    const markup = await renderWhole(await EndpointsPage());

    expect(markup).toContain("Clavia’s discovery document could not be read");
    expect(markup).not.toContain("/access/v1");
    expect(markup).not.toContain("OAuth 2.1 and OpenID Connect");
    expect(markup).toContain("https://management.acme.example/api/v1");
  });
});

describe("Token inspector", () => {
  it("reads a token by default, and builds one when the address asks", async () => {
    const read = await renderWhole(await TokenInspectorPage({ searchParams: Promise.resolve({}) }));

    expect(read).toContain('<h1 class="cl-head-title">Token inspector</h1>');
    expect(read).toContain('<button type="button" aria-pressed="true">Read a token</button>');
    expect(read).toContain('aria-label="Encoded token"');
    expect(read).toContain("Nothing to read yet");

    const build = await renderWhole(await TokenInspectorPage({ searchParams: Promise.resolve({ mode: "build" }) }));
    expect(build).toContain('<button type="button" aria-pressed="true">Build a token</button>');
    expect(build).toContain('value="https://auth.acme.example"');
    expect(build).toContain(">Build token</button>");
  });

  it("shows a token's header with what it means, its claims, and where it stands in time", () => {
    const decoded = decodeToken(ACCESS_TOKEN, NOW);
    if (decoded.kind === "invalid") throw new Error(decoded.reason);
    const markup = parts(decoded);

    expect(markup).toContain(
      '<dt class="cl-mono">typ</dt><dd><span class="cl-mono">at+jwt</span><span class="cl-muted"> · an access token (RFC 9068)</span>',
    );
    expect(markup).toContain("Valid now");
    expect(markup).toContain('<td class="cl-mono">aud</td>');
    expect(markup).toContain("Audience: who it is for");
    expect(markup).toContain('<span class="cl-badge cl-badge-mono">update:users</span>');
  });

  it("says an expired token is, and reads only the header of an encrypted one", () => {
    const expired = decodeToken(jwt({ alg: "HS256" }, { exp: NOW / 1000 - 60 }), NOW);
    if (expired.kind !== "jws") throw new Error("not a JWS");
    expect(parts(expired)).toContain("Expired");

    const encrypted = decodeToken(`${encode({ alg: "RSA-OAEP-256", enc: "A256GCM" })}.a.b.c.d`, NOW);
    if (encrypted.kind !== "jwe") throw new Error("not a JWE");
    const markup = parts(encrypted);
    expect(markup).toContain("This token is encrypted (JWE)");
    expect(markup).not.toContain(">Claims<");
  });

  it("names a token's type in words, any case, with or without application/", () => {
    expect(typeMeaning("JWT")).toBe("a JSON Web Token; Clavia's ID tokens");
    expect(typeMeaning("application/logout+jwt")).toBe("a logout token");
    expect(typeMeaning("other")).toBeNull();
    expect(typeMeaning(3)).toBeNull();
  });

  it("renders on the server with nothing to read, so nothing typed is ever sent", () => {
    expect(renderToStaticMarkup(<TokenInspector issuer="https://auth.acme.example" initialMode="read" />)).toContain(
      "Paste a token: its header and its claims show here",
    );
  });
});

describe("Your session", () => {
  it("describes the session, and keeps the token itself out of the page", async () => {
    const markup = await renderWhole(await SessionPage());

    expect(markup).toContain('<h1 class="cl-head-title">Your session</h1>');
    expect(markup).toContain('<a href="/users/3f2a91c0-77aa-4b1e-9d3c-5f0e1a2b91c0">Ada Lovelace</a>');
    expect(markup).toContain(", with a passkey");
    expect(markup).toContain("JWT, expires");
    expect(markup).toContain('href="/apis/rs_management">Change its format');
    expect(markup).toContain("<summary>…and 1 more</summary>");
    expect(markup).not.toContain(ACCESS_TOKEN);
    expect(markup).not.toContain(ACCESS_TOKEN.split(".")[2]);
    expect(markup).toContain(HIDDEN_TOKEN);
    expect(markup).toContain("Anyone holding this token can act as you until it expires");
    expect(markup).toContain(">Reveal token</button>");
    expect(markup).toContain("an access token (RFC 9068)");
  });

  it("says an opaque token has nothing to decode", async () => {
    state.token = "opaque-token-value-not-real-0123456789abcdef";
    const markup = await renderWhole(await SessionPage());

    expect(markup).toContain("Opaque");
    expect(markup).toContain("This token is opaque, so there is nothing to decode");
    expect(markup).not.toContain(state.token);
  });

  it("reveals the token only on demand: hidden behind its warning until the operator asks", async () => {
    const markup = renderToStaticMarkup(<RevealToken reveal={async () => ACCESS_TOKEN} />);

    expect(markup.indexOf("Anyone holding this token")).toBeLessThan(markup.indexOf("Reveal token"));
    expect(markup).not.toContain(ACCESS_TOKEN.slice(0, 10));
    expect(markup).not.toContain(">Hide<");
  });

  it("hands the operator their own token when they ask for it, read again from their session", async () => {
    await expect(revealAccessToken()).resolves.toBe(ACCESS_TOKEN);
  });
});

describe("Try a sign-in", () => {
  it("builds the request, opens it and redeems the code, from the applications and APIs registered", async () => {
    const markup = await renderWhole(
      await TrySignInPage({ searchParams: Promise.resolve({ client: "acme-reports" }) }),
    );

    expect(markup).toContain('<h1 class="cl-head-title">Try a sign-in</h1>');
    expect(markup).toContain(">Acme Reports — acme-reports</option>");
    expect(markup).toContain(">https://reports.acme.example/callback</option>");
    expect(markup).toContain(">Reports API — https://api.acme.example/reports</option>");
    expect(markup).toContain(">Phishing-resistant (a passkey)</option>");
    expect(markup).toContain("1 · Open the request");
    expect(markup).toContain("2 · Redeem the code");
    expect(markup).toContain("Callback URL");
  });

  it("says when no application signs people in, and when discovery cannot be read", async () => {
    state.api.clients = { list: async () => ({ items: [], total: 0, page: 1, per_page: 100 }) };
    expect(await renderWhole(await TrySignInPage({ searchParams: Promise.resolve({}) }))).toContain(
      "No application signs people in",
    );

    state.metadata = null;
    expect(await renderWhole(await TrySignInPage({ searchParams: Promise.resolve({}) }))).toContain(
      "Clavia’s discovery document could not be read",
    );
  });

  it("names the scope it needs", async () => {
    state.scopes = [];
    expect(await renderWhole(await TrySignInPage({ searchParams: Promise.resolve({}) }))).toContain(
      "You can't see applications",
    );
  });
});

describe("the tools' old addresses", () => {
  it("lead for good to the new ones, keeping what they were asked", async () => {
    state.redirected = [];
    await OldJwtPage({ searchParams: Promise.resolve({}) });
    await OldJwtPage({ searchParams: Promise.resolve({ mode: "build" }) });
    await OldAuthorizationRequestPage({ searchParams: Promise.resolve({ client: "acme reports" }) });
    await OldAuthorizationRequestPage({ searchParams: Promise.resolve({}) });

    expect(state.redirected).toEqual([
      "/tools/token-inspector",
      "/tools/token-inspector?mode=build",
      "/tools/try-sign-in?client=acme+reports",
      "/tools/try-sign-in",
    ]);
  });
});
