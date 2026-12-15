import { isEventType, isPeriod, isTargetType, type PERIODS } from "@/components/audit/describe";
import { eventCategory } from "@/components/audit/filters";
import { pageFrom } from "@/components/clavia/rules";
import type { AuditQuery } from "@/core/management/management-api";

export const PER_PAGE = 50;
const HOURS: Record<keyof typeof PERIODS, number> = { "24h": 24, "7d": 7 * 24, "30d": 30 * 24 };

/** The audit log's filters as the URL carries them, shared by the page and its CSV export. */
export type Search = {
  /** A kind of event the Event filter offers (`sign-ins`, `keys`…): several types at once. */
  event?: string;
  /** One event type, as the other pages link to it (`authentication.failed`). */
  type?: string;
  outcome?: string;
  period?: string;
  target_type?: string;
  target_id?: string;
  actor_user_id?: string;
  client_id?: string;
  page?: string;
};

/** Every filter the address may carry, the page aside. */
export const FILTERS = [
  "event",
  "type",
  "outcome",
  "period",
  "target_type",
  "target_id",
  "actor_user_id",
  "client_id",
] as const satisfies readonly (keyof Search)[];

/**
 * The filters from the URL, each kept only if it is one the API understands. A kind of event wins over a single type
 * (the filter sets one and clears the other). Every kind of target the contract names is applied, with its id: the
 * two go together, as Clavia asks.
 */
export function queryFrom(search: Search, now: number = Date.now()): AuditQuery {
  const category = eventCategory(search.event);
  const types =
    category !== undefined
      ? category.types
      : search.type !== undefined && isEventType(search.type)
        ? [search.type]
        : undefined;
  const target =
    search.target_type !== undefined &&
    search.target_id !== undefined &&
    search.target_id !== "" &&
    isTargetType(search.target_type)
      ? { type: search.target_type, id: search.target_id }
      : undefined;
  const hours = search.period !== undefined && isPeriod(search.period) ? HOURS[search.period] : undefined;

  return {
    page: pageFrom(search.page),
    perPage: PER_PAGE,
    ...(types !== undefined ? { types } : {}),
    ...(search.outcome === "success" || search.outcome === "failure" ? { outcome: search.outcome } : {}),
    ...(hours !== undefined ? { since: new Date(now - hours * 3600 * 1000) } : {}),
    ...(target !== undefined ? { target } : {}),
    ...(search.actor_user_id !== undefined && search.actor_user_id !== "" ? { actorUserId: search.actor_user_id } : {}),
    ...(search.client_id !== undefined && search.client_id !== "" ? { clientId: search.client_id } : {}),
  };
}

/** Whether the address narrows the log at all: what decides between "nothing matches" and "nothing recorded". */
export function isFiltered(search: Search): boolean {
  return FILTERS.some((key) => search[key] !== undefined && search[key] !== "");
}

/** The filters as a query string (`?…`, or nothing), the page dropped: a filtered view starts on its first page. */
export function filterQuery(search: Search): string {
  const query = new URLSearchParams();
  for (const key of FILTERS) {
    const value = search[key];
    if (value !== undefined && value !== "") query.set(key, value);
  }
  const qs = query.toString();

  return qs === "" ? "" : `?${qs}`;
}

/** The address of the log with these filters, on its first page. */
export function auditHref(search: Search): string {
  return `/audit${filterQuery(search)}`;
}
