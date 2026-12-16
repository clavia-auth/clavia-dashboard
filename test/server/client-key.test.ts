import { generateKeyPairSync } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const BASE = {
  CLAVIA_ISSUER: "https://auth.example.com",
  CLAVIA_CLIENT_ID: "clavia-dashboard",
  CLAVIA_MANAGEMENT_API: "https://management.example.com/api/v1/",
  DASHBOARD_URL: "https://management.example.com/dashboard",
  DASHBOARD_SESSION_SECRET: Buffer.alloc(32, 7).toString("base64url"),
  DASHBOARD_REDIS_URL: "redis://localhost:6379/2",
};

function privateJwk(): JsonWebKey & { kid: string } {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });

  return { ...(privateKey.export({ format: "jwk" }) as JsonWebKey), kid: "dashboard-1" };
}

/** `config()` and the key set route, each loaded afresh with `env` as the environment. */
async function load(env: Record<string, string>) {
  vi.resetModules();
  for (const [name, value] of Object.entries({ ...BASE, ...env })) {
    vi.stubEnv(name, value);
  }
  const { config } = await import("@/server/config");
  const { GET } = await import("@/app/.well-known/jwks.json/route");

  return { config, GET };
}

describe("the dashboard's credential", () => {
  beforeEach(() => {
    vi.stubEnv("CLAVIA_CLIENT_SECRET", "");
    vi.stubEnv("DASHBOARD_CLIENT_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is a key, published without its private half", async () => {
    const key = privateJwk();
    const { config, GET } = await load({ DASHBOARD_CLIENT_KEY: JSON.stringify(key) });
    delete process.env.CLAVIA_CLIENT_SECRET;

    expect(config().clientKey).toEqual(key);
    expect(config().clientSecret).toBeNull();
    const response = GET();
    expect(response.headers.get("Content-Type")).toBe("application/jwk-set+json");
    const { keys } = (await response.json()) as { keys: Record<string, unknown>[] };
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatchObject({ kty: "EC", crv: "P-256", kid: "dashboard-1", use: "sig", alg: "ES256" });
    expect(keys[0]).not.toHaveProperty("d");
  });

  it("is the system tenant's secret alone, and then no key set is served", async () => {
    const { config, GET } = await load({ CLAVIA_CLIENT_SECRET: "a-secret-of-sixteen-characters" });
    delete process.env.DASHBOARD_CLIENT_KEY;

    expect(config().clientSecret).toBe("a-secret-of-sixteen-characters");
    expect(config().clientKey).toBeNull();
    expect(GET().status).toBe(404);
  });

  it("is required, one or the other", async () => {
    const { config } = await load({});
    delete process.env.CLAVIA_CLIENT_SECRET;
    delete process.env.DASHBOARD_CLIENT_KEY;

    expect(() => config()).toThrow(/DASHBOARD_CLIENT_KEY: is required, or CLAVIA_CLIENT_SECRET/);
  });

  it("refuses a key that is not a private JWK, and never repeats it", async () => {
    const publicHalf = Object.fromEntries(Object.entries(privateJwk()).filter(([member]) => member !== "d"));
    const { config } = await load({ DASHBOARD_CLIENT_KEY: JSON.stringify(publicHalf) });
    delete process.env.CLAVIA_CLIENT_SECRET;
    expect(() => config()).toThrow(/DASHBOARD_CLIENT_KEY: must be a private JWK, as JSON: .*no "d"/);

    const { config: unreadable } = await load({ DASHBOARD_CLIENT_KEY: "{not json, d=secret}" });
    delete process.env.CLAVIA_CLIENT_SECRET;
    expect(() => unreadable()).toThrow(/it does not read as JSON$/m);
    expect(() => unreadable()).not.toThrow(/d=secret/);
  });
});
