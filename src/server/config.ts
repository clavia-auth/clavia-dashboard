import "server-only";

import { clientPublicKeys } from "@clavia-auth/core";
import { z } from "zod";

import { environmentName } from "@/core/environment";

/**
 * The dashboard's settings, read once from the environment and checked whole: a missing
 * or malformed value stops the server at its first request with every problem listed,
 * rather than surfacing as a failed sign-in later.
 */
const schema = z.object({
  /** The issuer, exactly as Clavia's discovery document states it: `https://auth.{domain}`. */
  CLAVIA_ISSUER: z.url({ protocol: /^https$/, error: "must be an https URL" }),
  /** The dashboard's own client id at Clavia's system tenant (a confidential, first-party client). */
  CLAVIA_CLIENT_ID: z.string().min(1),
  /**
   * Its client secret at the system tenant, sent with HTTP Basic, never to the browser: until that client signs in by
   * key too (`dashboard:register --include-system` at Clavia), for one minor version. Unset, the key below is used.
   */
  CLAVIA_CLIENT_SECRET: z.string().min(16, "must be at least 16 characters").optional(),
  /**
   * The dashboard's private key, a private JWK as JSON (EC P-256, OKP Ed25519 or RSA of 2048 bits or more, with its
   * `kid`): every tenant's `clavia-dashboard` client authenticates by it (`private_key_jwt`), and its public half is
   * served at `{DASHBOARD_URL}/.well-known/jwks.json`, which Clavia's `CLAVIA_DASHBOARD_JWKS_URI` names. Unset, the
   * dashboard serves the system tenant alone, with its secret.
   */
  DASHBOARD_CLIENT_KEY: z
    .string()
    .transform((value, context) => {
      try {
        const key = JSON.parse(value) as JsonWebKey;
        clientPublicKeys(key);

        return key;
      } catch (error) {
        // Never the value: it is a private key.
        context.addIssue({
          code: "custom",
          message: `must be a private JWK, as JSON: ${error instanceof TypeError ? error.message : "it does not read as JSON"}`,
        });

        return z.NEVER;
      }
    })
    .optional(),
  /** The Management API's identifier, which is also where it is served: `https://management.{domain}/api/v1/`. */
  CLAVIA_MANAGEMENT_API: z
    .url({ protocol: /^https$/, error: "must be an https URL" })
    .refine((value) => value.endsWith("/"), "must end with a slash"),
  /** Where the dashboard is reached by browsers: `https://management.{domain}/dashboard`. */
  DASHBOARD_URL: z
    .url({ protocol: /^https$/, error: "must be an https URL" })
    .transform((value) => value.replace(/\/+$/, "")),
  /**
   * 32 random bytes, base64url (`openssl rand -base64 32 | tr '+/' '-_' | tr -d '='`): the
   * key the session records are encrypted with at rest.
   */
  DASHBOARD_SESSION_SECRET: z
    .string()
    .refine((value) => Buffer.from(value, "base64url").length === 32, "must be 32 bytes, base64url-encoded"),
  /** Where sessions are kept. A database of its own, or a prefix nobody else uses. */
  DASHBOARD_REDIS_URL: z.url({ protocol: /^rediss?$/, error: "must be a redis:// or rediss:// URL" }),
  /** How long an operator stays signed in, whatever they do, in seconds. */
  DASHBOARD_SESSION_LIFETIME: z.coerce
    .number()
    .int()
    .min(300)
    .max(7 * 24 * 3600)
    .default(8 * 3600),
  /** How long a session survives without use, in seconds. */
  DASHBOARD_SESSION_IDLE_TIMEOUT: z.coerce
    .number()
    .int()
    .min(60)
    .max(24 * 3600)
    .default(3600),
  /**
   * What the operators call this deployment ("Production", "Staging"), in the top bar beside the issuer's host, so
   * nobody acts on one believing it is another. Unset: Development on a host reserved for testing, else Production.
   */
  DASHBOARD_ENVIRONMENT: z.string().trim().min(1).max(40).optional(),
});

export type DashboardConfig = Readonly<{
  issuer: URL;
  clientId: string;
  /** The system tenant's client secret, while it still has one. */
  clientSecret: string | null;
  /** The dashboard's private key, which every tenant's client (and the system tenant's, without a secret) proves itself with. */
  clientKey: JsonWebKey | null;
  managementApi: URL;
  /** The public base URL, without a trailing slash. */
  dashboardUrl: string;
  /** 32 bytes, base64url: what the session records are sealed with. */
  sessionKey: string;
  redisUrl: string;
  sessionLifetime: number;
  sessionIdleTimeout: number;
  /** The deployment's name for operators: the setting, or worked out from the issuer (`environmentName`). */
  environment: string;
}>;

let loaded: DashboardConfig | undefined;

export function config(): DashboardConfig {
  if (loaded !== undefined) {
    return loaded;
  }

  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  ${issue.path.join(".")}: ${issue.message}`);
    throw new Error(`The dashboard's configuration is invalid:\n${problems.join("\n")}`);
  }
  const env = parsed.data;
  if (env.CLAVIA_CLIENT_SECRET === undefined && env.DASHBOARD_CLIENT_KEY === undefined) {
    throw new Error(
      "The dashboard's configuration is invalid:\n  DASHBOARD_CLIENT_KEY: is required, or CLAVIA_CLIENT_SECRET for the system tenant alone",
    );
  }

  loaded = Object.freeze({
    issuer: new URL(env.CLAVIA_ISSUER),
    clientId: env.CLAVIA_CLIENT_ID,
    clientSecret: env.CLAVIA_CLIENT_SECRET ?? null,
    clientKey: env.DASHBOARD_CLIENT_KEY ?? null,
    managementApi: new URL(env.CLAVIA_MANAGEMENT_API),
    dashboardUrl: env.DASHBOARD_URL,
    sessionKey: env.DASHBOARD_SESSION_SECRET,
    redisUrl: env.DASHBOARD_REDIS_URL,
    sessionLifetime: env.DASHBOARD_SESSION_LIFETIME,
    sessionIdleTimeout: env.DASHBOARD_SESSION_IDLE_TIMEOUT,
    environment: environmentName(env.DASHBOARD_ENVIRONMENT, new URL(env.CLAVIA_ISSUER).host),
  });

  return loaded;
}
