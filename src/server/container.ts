import "server-only";

import { redisAttemptStore, redisReplayCache, redisSessionStore } from "@clavia-auth/core/redis";
import type { SignInRefused } from "@clavia-auth/core";
import { createClavia, type NextClavia } from "@clavia-auth/next";
import { Redis } from "ioredis";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import { ClaviaManagementApi } from "@/adapters/management-api/clavia-management-api";
import { OpenFgaModelLanguage } from "@/adapters/openfga/openfga-model-language";
import type { ModelLanguage } from "@/core/authorization/model-language";
import type { ProviderMetadata } from "@/core/endpoints";
import { MANAGEMENT_SCOPES } from "@/core/management/schemas";
import { otherTenantScopes } from "@/core/site";
import type { ManagementApi } from "@/core/management/management-api";

import { config } from "./config";
import { site, siteFor } from "./site";

/**
 * The composition root: the only module that knows which adapter implements which port. Signing operators in
 * and out, their sessions and the refresh of their tokens are `@clavia-auth/next`'s, on `@clavia-auth/core`: the
 * dashboard holds no protocol code of its own. Long-lived collaborators (the Redis connection, the SDK's cached
 * discovery) are built once per server process, kept on `globalThis` so that development's module reloading does
 * not open a connection per edit.
 */
type Services = Readonly<{
  /** The system tenant's sign-in: by its client secret while it has one, else by the dashboard's key. */
  system: NextClavia;
  /** Every other tenant's, by the dashboard's key, the issuer chosen by the request's host; null without the key. */
  tenants: NextClavia | null;
  redis: Redis;
}>;

const registry = globalThis as typeof globalThis & { __claviaDashboard?: Services };

/** What the dashboard asks Clavia for: who the operator is, and every management scope. */
export const REQUESTED_SCOPES: readonly string[] = ["openid", "profile", "email", ...Object.keys(MANAGEMENT_SCOPES)];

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
  // Everything but the tenant: one session secret and one Redis for every tenant. A session is the issuer's that
  // made it, and the SDK serves it on that issuer's host alone; the cookies are host-only (`__Host-`).
  const shared = {
    // The dashboard is served under `/dashboard` on each management host: the SDK adds the prefix to its routes
    // (`/dashboard/auth/…`), the return paths and the signed-out page.
    basePath: basePath(),
    sessionKey: settings.sessionKey,
    scopes: REQUESTED_SCOPES,
    session: { absoluteLifetime: settings.sessionLifetime, idleLifetime: settings.sessionIdleTimeout },
    signedOutPath: "/signed-out",
    sessions: redisSessionStore(redis),
    attempts: redisAttemptStore(redis),
    replayCache: redisReplayCache(redis),
    // When this session began: a session this young was itself the answer to a step-up (`stepUp`).
    onSignedIn: (_person: unknown, claims: Readonly<Record<string, unknown>>) => ({
      data: {
        signedInAt: Date.now(),
        amr: Array.isArray(claims.amr) ? claims.amr.filter((value) => typeof value === "string") : [],
      } satisfies SessionData,
    }),
    // A refused sign-in is said on the signed-out page of the host it was asked on, by its reason only: Clavia's
    // words never reach a page.
    signInFailed: (error: SignInRefused, request: Request) => {
      console.warn(`Sign-in refused (${error.reason})`);
      const dashboardUrl = siteFor(request.headers.get("host"))?.dashboardUrl ?? settings.dashboardUrl;

      return new Response(null, {
        status: 303,
        headers: { Location: `${dashboardUrl}/signed-out?reason=${error.reason}`, "Cache-Control": "no-store" },
      });
    },
  };
  // The system tenant's client keeps its secret until it moves to the key (`dashboard:register --include-system`);
  // `config()` refuses a dashboard with neither.
  const credential =
    settings.clientSecret === null
      ? { clientKey: settings.clientKey as JsonWebKey }
      : { clientSecret: settings.clientSecret };
  const system = createClavia({
    ...shared,
    ...credential,
    issuer: settings.issuer,
    clientId: settings.clientId,
    appUrl: new URL(settings.dashboardUrl).origin,
    audience: settings.managementApi.href,
  });
  const clientKey = settings.clientKey;
  const tenants =
    clientKey === null
      ? null
      : createClavia({
          ...shared,
          clientKey,
          // Every tenant here is another than the system one: none defines the tenants' own scopes.
          scopes: otherTenantScopes(REQUESTED_SCOPES),
          // The tenant of the request's host, with its own client and Management API; none for the system tenant's
          // host, which `system` serves.
          issuerFor: (request) => {
            const found = siteFor(new URL(request.url).host);

            return found === null || found.tenant === null
              ? null
              : {
                  issuer: found.issuer,
                  appUrl: new URL(found.dashboardUrl).origin,
                  clientId: found.clientId,
                  audience: found.managementApi.href,
                };
          },
        });
  registry.__claviaDashboard = { system, tenants, redis };

  return registry.__claviaDashboard;
}

/**
 * Where the dashboard is served on its host: `DASHBOARD_URL`'s path (`/dashboard`), which is `next.config`'s
 * `basePath`. A `return_to` the SDK's routes take is written under it, as the browser sees the page.
 */
export function basePath(): string {
  return new URL(config().dashboardUrl).pathname.replace(/\/+$/, "");
}

/**
 * Signing in and out, the operator's session and their access token (`@clavia-auth/next`), for the tenant the host
 * stands for (`siteFor`), or null for a host that stands for none.
 */
export function claviaFor(host: string | null): NextClavia | null {
  const found = siteFor(host);
  if (found === null) {
    return null;
  }

  return found.tenant === null ? services().system : services().tenants;
}

/** {@link claviaFor} the host of the request being rendered: the dashboard's `404` for one that stands for none. */
export async function clavia(): Promise<NextClavia> {
  await site();
  const found = claviaFor((await headers()).get("host"));
  if (found === null) {
    notFound();
  }

  return found;
}

/** The tenant's Management API on behalf of the operator whose access token this reads, before every call. */
export function managementApiFor(managementApi: URL, accessToken: () => Promise<string>): ManagementApi {
  return new ClaviaManagementApi(managementApi.origin, accessToken);
}

/**
 * Clavia's discovery document, as it is published (OpenID Connect Discovery §4), for the endpoints page to list.
 * Read as a page reads it, fresh: what it shows is what Clavia publishes now.
 */
export async function providerMetadata(): Promise<ProviderMetadata> {
  const issuer = (await site()).issuer.href.replace(/\/+$/, "");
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
