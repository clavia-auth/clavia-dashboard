import "server-only";

import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";

import { type Site, type SiteSettings, siteOf } from "@/core/site";

import { config } from "./config";

/**
 * Which of Clavia's tenants the dashboard serves a request for, by its host (`core/site.ts`): the system tenant on
 * `DASHBOARD_URL`'s host, a tenant on `management.{slug}.{root}` when the dashboard holds the key their clients
 * authenticate by (`DASHBOARD_CLIENT_KEY`). Everything a page names of Clavia (its issuer, its Management API, the
 * dashboard's client) is this tenant's, never the settings' when they are another's.
 */
export function siteSettings(): SiteSettings {
  const settings = config();

  return {
    issuer: settings.issuer,
    managementApi: settings.managementApi,
    dashboardUrl: settings.dashboardUrl,
    clientId: settings.clientId,
    tenants: settings.clientKey !== null,
  };
}

/** The tenant `host` stands for, or null: what the proxy and the sign-in routes, which have the request, ask. */
export function siteFor(host: string | null): Site | null {
  return siteOf(host, siteSettings());
}

/**
 * The tenant this request is for, read once per request: the dashboard's own `404` for a host that stands for none,
 * or for a tenant whose issuer does not answer as itself (design §5.7, step 1).
 */
export const site = cache(async (): Promise<Site> => {
  const found = siteFor((await headers()).get("host"));
  if (found === null || !(await issuerAnswers(found))) {
    notFound();
  }

  return found;
});

/** How long an answer of a tenant's issuer is kept: a tenant made or deleted shows within this. */
const KNOWN_FOR_MS = 5 * 60_000;
const UNKNOWN_FOR_MS = 60_000;
/** The most issuers remembered at once. */
const MOST_ISSUERS = 1000;
const answers = new Map<string, Readonly<{ answers: boolean; until: number }>>();

/**
 * Whether a tenant's issuer exists: its discovery document names it exactly (OpenID Connect Discovery §4.3). The
 * system tenant's is the deployment's own, and is not asked. Remembered for a while, so a page costs no call.
 */
async function issuerAnswers(found: Site): Promise<boolean> {
  if (found.tenant === null) {
    return true;
  }
  const issuer = found.issuer.href.replace(/\/+$/, "");
  const known = answers.get(issuer);
  if (known !== undefined && Date.now() < known.until) {
    return known.answers;
  }
  let answered = false;
  try {
    const response = await fetch(`${issuer}/.well-known/openid-configuration`, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    answered = response.ok && ((await response.json()) as { issuer?: unknown }).issuer === issuer;
  } catch {
    answered = false;
  }
  if (answers.size >= MOST_ISSUERS) {
    answers.clear();
  }
  answers.set(issuer, { answers: answered, until: Date.now() + (answered ? KNOWN_FOR_MS : UNKNOWN_FOR_MS) });

  return answered;
}
