import type { Route } from "next";

import type { PERIODS } from "@/components/audit/describe";
import type { AuditQuery, ListQuery } from "@/core/management/management-api";
import type { AuditEventType, ManagementScope } from "@/core/management/schemas";

/**
 * The overview's figures, and the one rule they keep: each is a link to the page that lists what it counts, with the
 * same filters and the same period, so following it opens the very set the number was. The audit log reads its period
 * as "the last 24 hours" from when it renders, as the figure does.
 */

/** The figures' period, as the audit log names it in its address. */
export const PERIOD = "24h" satisfies keyof typeof PERIODS;

const PERIOD_MS = 24 * 3600 * 1000;

/** The start of the figures' period at `now`: every figure of one render counts from the same instant. */
export function periodStart(now: number): Date {
  return new Date(now - PERIOD_MS);
}

/** A figure counted in the audit trail: one event type over the period. */
export type AuditFigure = Readonly<{ label: string; type: AuditEventType }>;

export const SIGN_INS: AuditFigure = { label: "Sign-ins · 24 h", type: "authentication.succeeded" };
export const REFUSED_SIGN_INS: AuditFigure = { label: "Refused sign-ins · 24 h", type: "authentication.failed" };

/** What an audit figure counts: a page of one event, read for its total. */
export function auditFigureQuery(figure: AuditFigure, now: number): AuditQuery {
  return { perPage: 1, types: [figure.type], since: periodStart(now) };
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
    gaps.push({ scope: "read:audit_events", what: "the sign-ins, why they were refused and what changed recently" });
  }
  if (!can(PEOPLE.needs)) gaps.push({ scope: PEOPLE.needs, what: "how many people there are" });
  if (!can(APPLICATIONS.needs)) gaps.push({ scope: APPLICATIONS.needs, what: "how many applications there are" });

  return gaps;
}
