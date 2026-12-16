import { generateKeyPairSync } from "node:crypto";

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ENV = {
  CLAVIA_ISSUER: "https://auth.example.com",
  CLAVIA_CLIENT_ID: "clavia-dashboard",
  CLAVIA_CLIENT_SECRET: "a-secret-of-sixteen-characters",
  CLAVIA_MANAGEMENT_API: "https://management.example.com/api/v1/",
  DASHBOARD_URL: "https://management.example.com/dashboard",
  DASHBOARD_SESSION_SECRET: Buffer.alloc(32, 7).toString("base64url"),
  DASHBOARD_REDIS_URL: "redis://localhost:6379/2",
  DASHBOARD_CLIENT_KEY: JSON.stringify({
    ...generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }),
    kid: "dashboard-1",
  }),
};

// The SDK runs inside Next.js's bundler; here, a stand-in whose browsers hold no session cookie.
vi.mock("@clavia-auth/next", () => ({
  createClavia: () => ({ core: { hasSessionCookie: () => false } }),
}));

/** A request as Next.js hands it to the proxy: under the basePath, on `host`. */
function request(host: string, path: string): NextRequest {
  return new NextRequest(`https://${host}/dashboard${path}`, {
    headers: { host },
    nextConfig: { basePath: "/dashboard" },
  });
}

describe("the proxy, by host", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const [name, value] of Object.entries(ENV)) {
      vi.stubEnv(name, value);
    }
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    delete (globalThis as { __claviaDashboard?: unknown }).__claviaDashboard;
  });

  it("sends a browser with no session to sign in, on the system tenant's host and a tenant's alike", async () => {
    const { proxy } = await import("@/proxy");

    for (const host of ["management.example.com", "management.acme.example.com"]) {
      const answer = proxy(request(host, "/users"));
      expect(answer.status, host).toBe(307);
      expect(new URL(answer.headers.get("Location") ?? "").host, host).toBe(host);
    }
  });

  it("names the host's own issuer as the one place a form may go", async () => {
    const { proxy } = await import("@/proxy");

    const policy = proxy(request("management.acme.example.com", "/signed-out")).headers.get("Content-Security-Policy");

    expect(policy).toContain("form-action 'self' https://auth.acme.example.com;");
  });

  it("is not found on a host that stands for no tenant, but for the signed-out page a health check asks for", async () => {
    const { proxy } = await import("@/proxy");

    expect(proxy(request("management.acme.example.org", "/users")).status).toBe(404);
    expect(proxy(request("127.0.0.1:3000", "/auth/sign-in")).status).toBe(404);
    const health = proxy(request("127.0.0.1:3000", "/signed-out"));
    expect(health.status).toBe(200);
    expect(health.headers.get("Content-Security-Policy")).toContain("form-action 'self';");
  });
});
