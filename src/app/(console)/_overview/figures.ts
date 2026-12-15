import type { Route } from "next";

import type { PERIODS } from "@/components/audit/describe";
import type { AuditQuery, ListQuery, UserListQuery } from "@/core/management/management-api";
import type { AuditEventType, AuthenticationMethod, ManagementScope } from "@/core/management/schemas";

/**
 * The overview's figures, and the one rule they keep: each is a link to the page that lists what it counts, with the
 * same filters and the same period, so following it opens the very set the number was. The audit log reads its period
 * as "the last 24 hours" from when it renders, as the figure does.
 */

/** The figures' period, as the audit log names it in its address. */
export const PERIOD = "24h" satisfies keyof typeof PERIODS;

const DAY_MS = 24 * 3600 * 1000;
const PERIOD_MS = DAY_MS;

/** The start of the figures' period at `now`: every figure of one render counts from the same instant. */
export function periodStart(now: number): Date {
  return new Date(now - PERIOD_MS);
}

/** A figure counted in the audit trail: one event type over the period, with one authentication method if `amr`. */
export type AuditFigure = Readonly<{ label: string; type: AuditEventType; amr?: AuthenticationMethod }>;

export const SIGN_INS: AuditFigure = { label: "Sign-ins · 24 h", type: "authentication.succeeded" };
export const REFUSED_SIGN_INS: AuditFigure = { label: "Refused sign-ins · 24 h", type: "authentication.failed" };
/**
 * The period's sign-ins completed with a second factor (`amr` lists `mfa`): not a tile of its own but the share of
 * {@link SIGN_INS} under it, so following the tile opens the very sign-ins the share is of.
 */
export const SECOND_FACTOR_SIGN_INS: AuditFigure = {
  label: "Sign-ins with a second factor · 24 h",
  type: "authentication.succeeded",
  amr: "mfa",
};

/** What an audit figure counts: a page of one event, read for its total. */
export function auditFigureQuery(figure: AuditFigure, now: number): AuditQuery {
  return {
    perPage: 1,
    types: [figure.type],
    since: periodStart(now),
    ...(figure.amr === undefined ? {} : { amr: figure.amr }),
  };
}

/**
 * The share of the period's sign-ins completed with a second factor, in whole percent; `null` when there were none,
 * which is no share at all. The two totals are read by two requests, so a sign-in recorded between them could make the
 * part exceed the whole: it is capped. A share that is neither none nor all never reads as 0% or 100%.
 */
export function secondFactorPercent(withSecondFactor: number, signIns: number): number | null {
  if (signIns <= 0) return null;
  const part = Math.min(Math.max(0, withSecondFactor), signIns);
  if (part === 0) return 0;
  if (part === signIns) return 100;

  return Math.min(99, Math.max(1, Math.round((part / signIns) * 100)));
}

/** The words under the sign-ins: their share with a second factor, or that there was nothing to take a share of. */
export function secondFactorCaption(withSecondFactor: number, signIns: number): string {
  const percent = secondFactorPercent(withSecondFactor, signIns);

  return percent === null ? "No sign-ins in the last 24 hours" : `${percent}% with a second factor`;
}

/**
 * The start of the week holding `now`: Monday at midnight UTC (ISO 8601). The dashboard cuts days at midnight UTC (the
 * sign-in chart's), so a week is the same for every operator, whatever their time zone, and for the server's clock.
 */
export function weekStart(now: number): Date {
  const date = new Date(now);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  // getUTCDay() counts from Sunday (0); Monday is the week's first day.
  const sinceMonday = (date.getUTCDay() + 6) % 7;

  return new Date(midnight - sinceMonday * DAY_MS);
}

/** What "joined this week" counts: the accounts created since the week started, a page of one read for its total. */
export function joinedThisWeekQuery(now: number): UserListQuery {
  return { perPage: 1, createdSince: weekStart(now) };
}

/** The words under the people: how many of them joined this week. */
export function joinedCaption(count: number): string {
  return count === 0 ? "No one joined this week" : `${count.toLocaleString("en")} joined this week`;
}

/** The audit log filtered as the figure counts: its type and its period. */
export function auditFigureHref(figure: AuditFigure): Route {
  return `/audit?${new URLSearchParams({ type: figure.type, period: PERIOD }).toString()}` as Route;
}

/**
 * A figure counted in a list of the directory: the list's total, unfiltered, and its page unfiltered too. `list` names
 * the Management API's list it reads.
 */
export type ListFigure = Readonly<{
  label: string;
  list: "users" | "clients";
  href: Route;
  needs: ManagementScope;
  query: ListQuery;
}>;

export const PEOPLE: ListFigure = {
  label: "People",
  list: "users",
  href: "/users",
  needs: "read:users",
  query: { perPage: 1 },
};
export const APPLICATIONS: ListFigure = {
  label: "Applications",
  list: "clients",
  href: "/applications",
  needs: "read:clients",
  query: { perPage: 1 },
};

/**
 * The events "What changed recently" lists: what someone changed (applications, people, roles, APIs, sign-in methods,
 * keys, tokens handed out, webhooks) and what the server flagged as an attack on a credential (a code or a refresh
 * token replayed, a passkey's counter going back). Not the sign-ins, sessions, consents and tokens issued, which
 * outnumber them by far and have their own figures. The audit API takes them comma-separated, at most 1024
 * characters.
 */
export const CHANGE_TYPES: readonly AuditEventType[] = [
  "token.code_replayed",
  "token.refresh_replayed",
  "passkey.counter_regressed",
  "client.created",
  "client.updated",
  "client.deleted",
  "client.secret_rotated",
  "client.granted",
  "client.grant_revoked",
  "user.created",
  "user.deleted",
  "user.roles_changed",
  "user.exported",
  "role.created",
  "role.updated",
  "role.deleted",
  "resource_server.created",
  "resource_server.updated",
  "resource_server.deleted",
  "resource_server.authorization_enabled",
  "resource_server.authorization_disabled",
  "connection.created",
  "connection.updated",
  "connection.deleted",
  "signing_key.created",
  "signing_key.rotated",
  "signing_key.revoked",
  "encryption_key.rotated",
  "saml_key.rotated",
  "initial_access_token.issued",
  "provisioning_token.issued",
  "provisioning_token.revoked",
  "webhook.created",
  "webhook.deleted",
  "webhook.disabled",
];

/** What a part of the overview needs and is about, for the notice that says what an operator cannot see. */
export type Gap = Readonly<{ scope: ManagementScope; what: string }>;

/**
 * The parts of the overview the operator's roles keep from them, each with the scope that would show it, in the order
 * the page shows them: the posture's own gaps are said in the posture.
 */
export function overviewGaps(can: (scope: ManagementScope) => boolean): Gap[] {
  const gaps: Gap[] = [];
  if (!can("read:audit_events")) {
    gaps.push({
      scope: "read:audit_events",
      what: "the sign-ins, how many had a second factor, why they were refused and what changed recently",
    });
  }
  if (!can(PEOPLE.needs)) {
    gaps.push({ scope: PEOPLE.needs, what: "how many people there are and how many joined this week" });
  }
  if (!can(APPLICATIONS.needs)) gaps.push({ scope: APPLICATIONS.needs, what: "how many applications there are" });

  return gaps;
}
