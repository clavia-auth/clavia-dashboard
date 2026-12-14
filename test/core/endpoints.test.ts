import { describe, expect, it } from "vitest";

import { authorizationApiAudience, endpointsOverview } from "@/core/endpoints";

const settings = {
  issuer: new URL("https://auth.clavia.test"),
  managementApi: new URL("https://management.clavia.test/api/v1/"),
};

const urls = (overview: ReturnType<typeof endpointsOverview>) =>
  Object.fromEntries(overview.groups.flatMap((group) => group.endpoints).map((e) => [e.name, e.url]));

describe("endpointsOverview", () => {
  it("starts with the issuer and its discovery document, then what Clavia serves on the management host", () => {
    const overview = endpointsOverview(settings, null);
    const found = urls(overview);

    expect(overview.groups.map((group) => group.title)).toEqual([
      "Start here",
      "OAuth 2.1 and OpenID Connect",
      "Management",
    ]);
    expect(overview.groups[0]?.endpoints.map((endpoint) => endpoint.name)).toEqual(["Issuer", "Discovery"]);
    expect(found["Issuer"]).toBe("https://auth.clavia.test");
    expect(found["Discovery"]).toBe("https://auth.clavia.test/.well-known/openid-configuration");
    expect(found["Management API"]).toBe("https://management.clavia.test/api/v1/");
    expect(found["SCIM"]).toBe("https://management.clavia.test/scim/v2");
  });

  it("names the Authorization API only where Clavia registered it", () => {
    expect(urls(endpointsOverview(settings, null))["Authorization API"]).toBeUndefined();
    expect(urls(endpointsOverview(settings, null, true))["Authorization API"]).toBe(
      "https://management.clavia.test/access/v1",
    );
    expect(authorizationApiAudience(settings.managementApi)).toBe("https://management.clavia.test/access");
  });

  it("says discovery was not read, and lists no provider endpoint it could not know", () => {
    const overview = endpointsOverview(settings, null);

    expect(overview.discovered).toBe(false);
    expect(urls(overview)["Token"]).toBeUndefined();
    expect(overview.capabilities).toEqual([]);
  });

  it("shows the endpoints the document names and leaves out what it does not", () => {
    const overview = endpointsOverview(settings, {
      token_endpoint: "https://auth.clavia.test/oauth2/token",
      jwks_uri: "https://auth.clavia.test/.well-known/jwks.json",
      grant_types_supported: ["authorization_code", 3],
      scopes_supported: ["openid"],
      code_challenge_methods_supported: [],
    });
    const found = urls(overview);

    expect(overview.discovered).toBe(true);
    expect(found["Token"]).toBe("https://auth.clavia.test/oauth2/token");
    expect(found["Key set"]).toBe("https://auth.clavia.test/.well-known/jwks.json");
    expect(found["Revocation"]).toBeUndefined();
    expect(overview.capabilities).toEqual([{ name: "Grant types", values: ["authorization_code"] }]);
  });

  it("never shows a value that is not an http(s) address as one", () => {
    const found = urls(
      endpointsOverview(settings, {
        token_endpoint: "javascript:alert(1)",
        userinfo_endpoint: "not a url",
        revocation_endpoint: 42,
      }),
    );

    expect(found["Token"]).toBeUndefined();
    expect(found["Userinfo"]).toBeUndefined();
    expect(found["Revocation"]).toBeUndefined();
  });
});

describe("endpointsOverview specifications", () => {
  it("links each specification to where it is published, and none to somewhere unnamed", () => {
    const overview = endpointsOverview(settings, { token_endpoint: "https://auth.clavia.test/oauth2/token" });
    const specs = overview.groups.flatMap((group) => group.endpoints).flatMap((endpoint) => endpoint.specs);

    expect(specs.find((spec) => spec.label === "RFC 6749 §3.2")?.url).toBe(
      "https://www.rfc-editor.org/rfc/rfc6749#section-3.2",
    );
    expect(specs.find((spec) => spec.label.startsWith("OpenID Connect Discovery"))?.url).toMatch(
      /^https:\/\/openid\.net\/specs\/openid-connect-discovery-1_0\.html/,
    );
    expect(specs.every((spec) => spec.url === null || spec.url.startsWith("https://"))).toBe(true);
  });
});
