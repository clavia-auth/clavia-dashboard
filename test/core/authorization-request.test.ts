import { describe, expect, it } from "vitest";

import {
  authorizationParameters,
  authorizationUrl,
  draftProblems,
  provider,
  pushedRequest,
  readCallback,
  type RequestClient,
  type RequestDraft,
  requestClients,
  tokenCommand,
} from "@/core/authorization-request";
import type { Client } from "@/core/management/schemas";

const CLAVIA = provider({
  issuer: "https://auth.clavia.test",
  authorization_endpoint: "https://auth.clavia.test/oauth2/authorize",
  token_endpoint: "https://auth.clavia.test/oauth2/token",
  pushed_authorization_request_endpoint: "https://auth.clavia.test/oauth2/par",
  scopes_supported: ["openid", "profile", "email", "offline_access"],
  prompt_values_supported: ["none", "login"],
  acr_values_supported: ["phr"],
  ui_locales_supported: ["en", "fr"],
});
if (CLAVIA === null) throw new Error("no provider");

const APP: RequestClient = {
  clientId: "acme-web",
  name: "Acme",
  authMethod: "client_secret_basic",
  redirectUris: ["https://acme.test/callback"],
  requirePar: false,
  dpop: false,
};

const DRAFT: RequestDraft = {
  clientId: "acme-web",
  redirectUri: "https://acme.test/callback",
  audience: "https://api.acme.test",
  scopes: ["openid", "read:orders"],
  state: "state-1",
  nonce: "nonce-1",
  codeChallenge: "challenge-1",
  prompt: "",
  acrValues: "",
  loginHint: "",
  maxAge: "",
  uiLocales: "",
};

describe("provider", () => {
  it("reads the endpoints and what Clavia advertises", () => {
    expect(CLAVIA).toMatchObject({ parEndpoint: "https://auth.clavia.test/oauth2/par", acrValues: ["phr"] });
  });

  it("is null without an endpoint the request needs", () => {
    expect(provider({ issuer: "https://auth.clavia.test" })).toBeNull();
  });
});

describe("requestClients", () => {
  it("keeps the applications with the code flow and a redirect URI", () => {
    const client = (fields: Partial<Client>) =>
      ({
        client_id: "c",
        name: "C",
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code"],
        redirect_uris: ["https://c.test/cb"],
        require_pushed_authorization_requests: true,
        dpop_bound_access_tokens: false,
        ...fields,
      }) as Client;

    const kept = requestClients([
      client({}),
      client({ client_id: "machine", grant_types: ["client_credentials"] }),
      client({ client_id: "nowhere", redirect_uris: [] }),
    ]);

    expect(kept).toEqual([
      {
        clientId: "c",
        name: "C",
        authMethod: "none",
        redirectUris: ["https://c.test/cb"],
        requirePar: true,
        dpop: false,
      },
    ]);
  });
});

describe("authorizationParameters", () => {
  it("lists the request in order, with PKCE, leaving out what is empty", () => {
    expect(authorizationParameters({ ...DRAFT, prompt: "login", maxAge: " 300 " })).toEqual([
      ["response_type", "code"],
      ["client_id", "acme-web"],
      ["redirect_uri", "https://acme.test/callback"],
      ["scope", "openid read:orders"],
      ["audience", "https://api.acme.test"],
      ["state", "state-1"],
      ["nonce", "nonce-1"],
      ["code_challenge", "challenge-1"],
      ["code_challenge_method", "S256"],
      ["prompt", "login"],
      ["max_age", "300"],
    ]);
  });

  it("sends no nonce and no audience when neither applies", () => {
    const names = authorizationParameters({ ...DRAFT, audience: null, scopes: ["read:orders"] }).map(([name]) => name);

    expect(names).not.toContain("nonce");
    expect(names).not.toContain("audience");
  });

  it("makes an address whose query reads back as the parameters", () => {
    const parameters = authorizationParameters(DRAFT);
    const url = new URL(authorizationUrl(CLAVIA.authorizationEndpoint, parameters));

    expect(url.origin + url.pathname).toBe("https://auth.clavia.test/oauth2/authorize");
    expect([...url.searchParams]).toEqual(parameters);
  });
});

describe("draftProblems", () => {
  it("names what Clavia would refuse", () => {
    expect(draftProblems({ ...DRAFT, maxAge: "-1", scopes: [], prompt: "none", acrValues: "phr" })).toEqual({
      maxAge: expect.any(String),
      scopes: expect.any(String),
      prompt: expect.any(String),
    });
    expect(draftProblems(DRAFT)).toEqual({});
  });
});

describe("tokenCommand", () => {
  const grant = { code: "code-1", redirectUri: "https://acme.test/callback", verifier: "verifier-1" };

  it("authenticates with HTTP Basic, the secret left as a placeholder", () => {
    expect(tokenCommand(CLAVIA, APP, grant)).toBe(
      [
        "curl -X POST 'https://auth.clavia.test/oauth2/token'",
        "-u 'acme-web:<CLIENT_SECRET>'",
        "--data-urlencode 'grant_type=authorization_code'",
        "--data-urlencode 'code=code-1'",
        "--data-urlencode 'redirect_uri=https://acme.test/callback'",
        "--data-urlencode 'code_verifier=verifier-1'",
      ].join(" \\\n  "),
    );
  });

  it("names a public client in the body, and a DPoP client's proof", () => {
    const command = tokenCommand(CLAVIA, { ...APP, authMethod: "none", dpop: true }, grant);

    expect(command).toContain("--data-urlencode 'client_id=acme-web'");
    expect(command).not.toContain("CLIENT_SECRET");
    expect(command).toContain("-H 'DPoP: <PROOF>'");
  });

  it("posts the secret for client_secret_post, and quotes what a shell would split", () => {
    const command = tokenCommand(CLAVIA, { ...APP, authMethod: "client_secret_post" }, { ...grant, code: "it's" });

    expect(command).toContain("--data-urlencode 'client_secret=<CLIENT_SECRET>'");
    expect(command).toContain(`--data-urlencode 'code=it'\\''s'`);
  });
});

describe("pushedRequest", () => {
  it("pushes the request, then opens Clavia with its request_uri", () => {
    const pushed = pushedRequest(CLAVIA, APP, authorizationParameters(DRAFT));

    expect(pushed?.command).toMatch(/^curl -X POST 'https:\/\/auth\.clavia\.test\/oauth2\/par'/);
    expect(pushed?.command).toContain("--data-urlencode 'code_challenge=challenge-1'");
    expect(pushed?.url).toBe("https://auth.clavia.test/oauth2/authorize?client_id=acme-web&request_uri=<REQUEST_URI>");
  });
});

describe("readCallback", () => {
  const expected = { redirectUri: "https://acme.test/callback", state: "state-1", issuer: "https://auth.clavia.test" };

  it("reads the code of a response that matches the request", () => {
    expect(
      readCallback("https://acme.test/callback?code=abc&state=state-1&iss=https%3A%2F%2Fauth.clavia.test", expected),
    ).toEqual({ kind: "code", code: "abc", problems: [] });
  });

  it("says what does not match", () => {
    const callback = readCallback("https://evil.test/callback?code=abc&state=other", expected);

    expect(callback.kind === "code" && callback.problems).toHaveLength(3);
  });

  it("reads Clavia's refusal", () => {
    expect(readCallback("https://acme.test/callback?error=access_denied&error_description=No", expected)).toEqual({
      kind: "error",
      error: "access_denied",
      description: "No",
    });
  });

  it.each(["not a url", "https://acme.test/callback?state=state-1"])("refuses %j", (address) => {
    expect(readCallback(address, expected).kind).toBe("invalid");
  });
});
