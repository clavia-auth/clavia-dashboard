import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { Operator } from "@/core/operator";
import type { ManagementError } from "@/core/management/errors";
import type { ManagementApi } from "@/core/management/management-api";

import { basePath, clavia, managementApiFor, type SessionData } from "./container";
import { site } from "./site";

export type SignedIn = Readonly<{
  operator: Operator;
  api: ManagementApi;
  /** When this dashboard session began, in milliseconds since the epoch. */
  signedInAt: number;
  /** How the operator signed in (`amr`); empty for a session begun before the dashboard kept it. */
  amr: readonly string[];
}>;

/**
 * The Data Access Layer: the one way a page or an action learns who is signed in and reaches the Management API
 * on their behalf. Read once per request (React `cache`), re-checked by every server action, never trusted from
 * the client. The session and its access token, refreshed when due under the session's lock, are
 * `@clavia-auth/next`'s; a browser with no session, or one Clavia no longer refreshes, is sent to sign in.
 */
export const signedIn = cache(async (): Promise<SignedIn> => {
  const [here, tenant] = await Promise.all([clavia(), site()]);
  const session = await here.session();
  const accessToken = session === null ? null : await here.accessToken();
  if (session === null || accessToken === null) {
    redirect(signInPath((await headers()).get("x-dashboard-path")));
  }
  const data = session.data as Partial<SessionData> | null;

  return {
    operator: Operator.of(session),
    api: managementApiFor(tenant.managementApi, () => Promise.resolve(accessToken)),
    signedInAt: typeof data?.signedInAt === "number" ? data.signedInAt : 0,
    amr: Array.isArray(data?.amr) ? data.amr.filter((value): value is string => typeof value === "string") : [],
  };
});

/**
 * The operator's access token itself, for the Session tool alone: its decoded view, and its Reveal action, the one
 * deliberate exception to "no token reaches the browser". Every other page and action reaches the Management API
 * through `signedIn().api`, which never hands the token out.
 */
export const sessionAccessToken = cache(async (): Promise<string> => {
  await signedIn();
  const accessToken = await (await clavia()).accessToken();
  if (accessToken === null) {
    redirect(signInPath((await headers()).get("x-dashboard-path")));
  }

  return accessToken;
});

/**
 * A session this young was itself the answer to the Management API's challenge, so asking
 * again would only go round in circles.
 */
const STEP_UP_GRACE = 60_000;

/**
 * The Management API refused the operator's token for a sign-in that fell short (RFC 9470
 * §3): send them to sign in again with the `acr_values` the challenge names, and back to the
 * page they were on. Clavia then asks for the missing factor only, not the password again.
 *
 * Returns, without redirecting, when there is nothing sensible to ask for: the challenge named
 * no level, or the session is too young to be one that fell short and a new sign-in would not
 * change the answer. The caller then shows the refusal.
 */
export async function stepUp(error: ManagementError): Promise<void> {
  if (error.acrValues === null) {
    return;
  }
  const { signedInAt } = await signedIn();
  if (Date.now() - signedInAt < STEP_UP_GRACE) {
    return;
  }

  redirect(signInPath((await headers()).get("x-dashboard-path"), error.acrValues));
}

/**
 * The sign-in route, coming back to `returnTo` (a path inside the dashboard) afterwards, and
 * asking for `acrValues` when a step-up is the reason.
 */
export function signInPath(returnTo: string | null, acrValues: string | null = null): "/auth/sign-in" {
  const query = new URLSearchParams();
  if (returnTo !== null && returnTo !== "/") {
    // The SDK's routes take the page to come back to as the browser sees it, under the basePath; Next's
    // `redirect()` adds the basePath to the sign-in path itself.
    query.set("return_to", `${basePath()}${returnTo}`);
  }
  if (acrValues !== null) {
    query.set("acr_values", acrValues);
  }
  const search = query.size === 0 ? "" : `?${query.toString()}`;

  return `/auth/sign-in${search}` as "/auth/sign-in";
}
