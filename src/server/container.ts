import "server-only";

import { redisAttemptStore, redisReplayCache, redisSessionStore } from "@clavia-auth/core/redis";
import { createClavia, type NextClavia } from "@clavia-auth/next";
import { Redis } from "ioredis";

import { ClaviaManagementApi } from "@/adapters/management-api/clavia-management-api";
import { OpenFgaModelLanguage } from "@/adapters/openfga/openfga-model-language";
import type { ModelLanguage } from "@/core/authorization/model-language";
import type { ProviderMetadata } from "@/core/endpoints";
import { MANAGEMENT_SCOPES } from "@/core/management/schemas";
import type { ManagementApi } from "@/core/management/management-api";

import { config } from "./config";

/**
 * The composition root: the only module that knows which adapter implements which port. Signing operators in
 * and out, their sessions and the refresh of their tokens are `@clavia-auth/next`'s, on `@clavia-auth/core`: the
 * dashboard holds no protocol code of its own. Long-lived collaborators (the Redis connection, the SDK's cached
 * discovery) are built once per server process, kept on `globalThis` so that development's module reloading does
 * not open a connection per edit.
 */
type Services = { clavia: NextClavia; redis: Redis };

const registry = globalThis as typeof globalThis & { __claviaDashboard?: Services };

/** What the dashboard asks Clavia for: who the operator is, and every management scope. */
export const REQUESTED_SCOPES: readonly string[] = ["openid", "profile", "email", ...Object.keys(MANAGEMENT_SCOPES)];

/** What the dashboard keeps in a session beside what the SDK keeps: when the operator signed in. */
/**
 * What the dashboard keeps in a session: when it began, and how the operator signed in (the ID token's `amr`,
 * RFC 8176), for the operator's card. A step-up signs in again, so both follow it.
 */
export type SessionData = Readonly<{ signedInAt: number; amr: readonly string[] }>;

function services(): Services {
  if (registry.__claviaDashboard !== undefined) {
    return registry.__claviaDashboard;
  }
  const settings = config();
  const redis = new Redis(settings.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
  const clavia = createClavia({
    issuer: settings.issuer,
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    // The dashboard is served under `/dashboard` on `management.{domain}`: the SDK takes the origin and the
    // `basePath`, and adds the prefix to its routes (`/dashboard/auth/…`), the return paths and the signed-out page.
    appUrl: new URL(settings.dashboardUrl).origin,
    basePath: basePath(),
    sessionKey: settings.sessionKey,
    scopes: REQUESTED_SCOPES,
    audience: settings.managementApi.href,
    session: { absoluteLifetime: settings.sessionLifetime, idleLifetime: settings.sessionIdleTimeout },
    signedOutPath: "/signed-out",
    sessions: redisSessionStore(redis),
    attempts: redisAttemptStore(redis),
    replayCache: redisReplayCache(redis),
    // When this session began: a session this young was itself the answer to a step-up (`stepUp`).
    onSignedIn: (_person, claims) => ({
      data: {
        signedInAt: Date.now(),
        amr: Array.isArray(claims.amr) ? claims.amr.filter((value) => typeof value === "string") : [],
      } satisfies SessionData,
    }),
    // A refused sign-in is said on the signed-out page, by its reason only: Clavia's words never reach a page.
    signInFailed: (error) => {
      console.warn(`Sign-in refused (${error.reason})`);

      return new Response(null, {
        status: 303,
        headers: {
          Location: `${settings.dashboardUrl}/signed-out?reason=${error.reason}`,
          "Cache-Control": "no-store",
        },
      });
    },
  });
  registry.__claviaDashboard = { clavia, redis };

  return registry.__claviaDashboard;
}

/**
 * Where the dashboard is served on its host: `DASHBOARD_URL`'s path (`/dashboard`), which is `next.config`'s
 * `basePath`. A `return_to` the SDK's routes take is written under it, as the browser sees the page.
 */
export function basePath(): string {
  return new URL(config().dashboardUrl).pathname.replace(/\/+$/, "");
}

/** Signing in and out, the operator's session and their access token (`@clavia-auth/next`). */
export function clavia(): NextClavia {
  return services().clavia;
}

/** The Management API on behalf of the operator whose access token this reads, before every call. */
export function managementApiFor(accessToken: () => Promise<string>): ManagementApi {
  return new ClaviaManagementApi(config().managementApi.origin, accessToken);
}

/**
 * Clavia's discovery document, as it is published (OpenID Connect Discovery §4), for the endpoints page to list.
 * Read as a page reads it, fresh: what it shows is what Clavia publishes now.
 */
export async function providerMetadata(): Promise<ProviderMetadata> {
  const issuer = config().issuer.href.replace(/\/+$/, "");
  const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) {
    throw new Error(`Clavia's discovery document answered ${String(response.status)}.`);
  }

  return (await response.json()) as ProviderMetadata;
}

const MODEL_LANGUAGE: ModelLanguage = new OpenFgaModelLanguage();

/** OpenFGA's modelling language, which an API's authorization model is edited in. */
export function modelLanguage(): ModelLanguage {
  return MODEL_LANGUAGE;
}
