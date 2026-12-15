import "server-only";

import { unstable_rethrow } from "next/navigation";
import { cache } from "react";

import { dayBuckets, type DayCounts } from "@/components/audit/activity";
import { isManagementError } from "@/core/management/errors";
import type { AuditEvent, ManagementScope, Page } from "@/core/management/schemas";
import {
  operatorLines,
  passwordScreeningLines,
  pkceLines,
  POSTURE_SCOPES,
  type PostureCheckName,
  type PostureLine,
  provisioningLines,
  signingKeyLines,
  sortedLines,
  webhookLines,
} from "@/core/posture";
import { load } from "@/server/load";
import { managementApiRegistration } from "@/server/management-api-registration";
import { signedIn } from "@/server/operator";

import {
  type AuditFigure,
  auditFigureQuery,
  joinedThisWeekQuery,
  periodStart,
  REFUSED_SIGN_INS,
  SECOND_FACTOR_SIGN_INS,
  SIGN_INS,
} from "./figures";

/** The moment the overview is read at: every figure, the posture and the refusals count from it. */
export const overviewNow = cache(() => Date.now());

/** At most this many pages of a list are read for a check or a breakdown: 500 items, five requests. */
const MOST_PAGES = 5;
/** The Management API's largest page. */
const PER_PAGE = 100;

/** The items of a list, page by page, up to {@link MOST_PAGES}; with the list's total, to say when it read fewer. */
async function firstPages<T>(read: (page: number) => Promise<Page<T>>): Promise<{ items: T[]; total: number }> {
  const first = await load(read(1));
  const pages = Math.min(MOST_PAGES, Math.ceil(first.total / Math.max(1, first.per_page)));
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => load(read(index + 2))));

  return { items: [first, ...rest].flatMap((page) => page.items), total: first.total };
}

export type Posture = Readonly<{
  lines: readonly PostureLine[];
  /** The scopes the operator's token lacks for a check, each named once. */
  missing: readonly ManagementScope[];
  /** How many checks Clavia did not answer for. */
  failed: number;
}>;

/**
 * The security posture: each check the operator's token can read, run in parallel. A check Clavia does not answer
 * (a key management service holding the keys is not a failure: rotation is then the operator's, outside Clavia) is
 * counted, and the others stand.
 */
export const posture = cache(async (): Promise<Posture> => {
  const { operator, api, amr } = await signedIn();
  const now = overviewNow();
  const checks: Record<PostureCheckName, () => Promise<PostureLine[]>> = {
    provisioning: async () =>
      provisioningLines(
        (await firstPages((page) => api.provisioningTokens.list({ page, perPage: PER_PAGE }))).items,
        now,
      ),
    webhooks: async () => webhookLines(await load(api.webhooks.list()), now),
    signingKeys: async () => {
      try {
        return signingKeyLines(await load(api.signingKeys.list()), now);
      } catch (error) {
        unstable_rethrow(error);
        if (isManagementError(error, "conflict")) return [];
        throw error;
      }
    },
    operators: async () => {
      const registration = await managementApiRegistration();
      if (registration === null) throw new Error("The Management API's registration could not be read.");
      return operatorLines(registration, amr);
    },
    passwords: async () => passwordScreeningLines(await load(api.connections.passwordScreening())),
    pkce: async () => {
      const { items, total } = await firstPages((page) => api.clients.list({ page, perPage: PER_PAGE }));
      return pkceLines(items, total);
    },
  };

  const names = Object.keys(checks) as PostureCheckName[];
  const allowed = names.filter((name) => operator.can(POSTURE_SCOPES[name]));
  const results = await Promise.all(
    allowed.map(async (name) => {
      try {
        return await checks[name]();
      } catch (error) {
        unstable_rethrow(error);
        return null;
      }
    }),
  );

  return {
    lines: sortedLines(results.flatMap((lines) => lines ?? [])),
    missing: [...new Set(names.filter((name) => !allowed.includes(name)).map((name) => POSTURE_SCOPES[name]))],
    failed: results.filter((lines) => lines === null).length,
  };
});

/**
 * An audit figure's count, read once per request: the sign-ins' tile and their share with a second factor both need
 * {@link SIGN_INS}' total. Keyed by the figure, one of the module's constants.
 */
export const figureTotal = cache(async (figure: AuditFigure): Promise<number> => {
  const { api } = await signedIn();

  return (await load(api.auditEvents.list(auditFigureQuery(figure, overviewNow())))).total;
});

/**
 * A figure the page can do without: a Clavia older than the filter it reads refuses it (`400`), and a token without
 * its scope is refused (`403`); either way the figure is left out, never an error on the page. Anything else is
 * thrown, as the other figures' failures are.
 */
async function leftOutIfRefused<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    unstable_rethrow(error);
    if (isManagementError(error, "invalid") || isManagementError(error, "forbidden")) return null;
    throw error;
  }
}

export type SecondFactorShare = Readonly<{ withSecondFactor: number; signIns: number }>;

/**
 * The period's sign-ins, and how many of them were completed with a second factor: two counts in parallel (`amr=mfa`
 * from Clavia 0.16), the first shared with the sign-ins' tile. `null` when Clavia refuses the filter.
 */
export const secondFactorShare = cache((): Promise<SecondFactorShare | null> =>
  leftOutIfRefused(async () => {
    const [withSecondFactor, signIns] = await Promise.all([figureTotal(SECOND_FACTOR_SIGN_INS), figureTotal(SIGN_INS)]);

    return { withSecondFactor, signIns };
  }),
);

/** How many accounts were created since the week started (`created_since` from Clavia 0.16); `null` when refused. */
export const joinedThisWeek = cache((): Promise<number | null> =>
  leftOutIfRefused(async () => {
    const { api } = await signedIn();

    return (await load(api.users.list(joinedThisWeekQuery(overviewNow())))).total;
  }),
);

export type Refusals = Readonly<{
  /** The refused sign-ins read, newest first: all of the period's, or the latest {@link MOST_PAGES} pages. */
  events: readonly AuditEvent[];
  total: number;
}>;

/**
 * The period's refused sign-ins, read once for the figure's caption and the reasons' breakdown: the audit API counts
 * them but does not group them, so they are read and grouped here, by the reason Clavia recorded on each.
 */
export const refusals = cache(async (): Promise<Refusals> => {
  const { api } = await signedIn();
  const since = periodStart(overviewNow());
  const { items, total } = await firstPages((page) =>
    api.auditEvents.list({ page, perPage: PER_PAGE, types: [REFUSED_SIGN_INS.type], since }),
  );

  return { events: items, total };
});

/** How many days the chart shows. */
export const CHART_DAYS = 7;

/**
 * Sign-ins and refusals for each of the last seven days, cut at midnight UTC: the audit API does not aggregate, so
 * each day is two counts, a page of one event read for its total. Fourteen small requests, in parallel.
 */
export async function signInDays(): Promise<DayCounts[]> {
  const { api } = await signedIn();

  return Promise.all(
    dayBuckets(new Date(overviewNow()), CHART_DAYS).map(async ({ since, until }) => {
      const [succeeded, refused] = await Promise.all([
        load(api.auditEvents.list({ perPage: 1, types: ["authentication.succeeded"], since, until })),
        load(api.auditEvents.list({ perPage: 1, types: ["authentication.failed"], since, until })),
      ]);

      return { day: since, signedIn: succeeded.total, refused: refused.total };
    }),
  );
}
