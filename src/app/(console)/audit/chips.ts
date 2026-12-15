import type { Route } from "next";

import { isTargetType, targetLabel } from "@/components/audit/describe";
import type { AuditNames } from "@/components/audit/names";
import { shortId } from "@/components/audit/actor";

import { auditHref, type Search } from "./query";

/** A filter the selects do not show, as a chip: what it narrows the log to, and the log without it. */
export type FilterChip = Readonly<{ label: string; remove: Route }>;

/**
 * The filters another page or an event's detail put in the address, which no select shows: the thing the events are
 * about, the person who acted, the application they acted through. Each is named as the operator knows it, where they
 * may read its name, and removing one keeps the others.
 */
export function filterChips(search: Search, names: AuditNames): FilterChip[] {
  const chips: FilterChip[] = [];
  const without = (...keys: (keyof Search)[]) => {
    const rest: Search = { ...search };
    for (const key of keys) delete rest[key];

    return auditHref(rest) as Route;
  };
  const { target_type: type, target_id: id } = search;
  if (type !== undefined && id !== undefined && id !== "" && isTargetType(type)) {
    const name =
      type === "user"
        ? names.users[id]
        : type === "client"
          ? names.clients[id]
          : type === "role"
            ? names.roles[id]
            : type === "resource_server"
              ? names.resourceServers[id]
              : type === "webhook"
                ? names.webhooks[id]
                : type === "connection"
                  ? id
                  : undefined;
    chips.push({ label: `${targetLabel(type)} ${name ?? shortId(id)}`, remove: without("target_type", "target_id") });
  }
  if (search.actor_user_id !== undefined && search.actor_user_id !== "") {
    const person = names.users[search.actor_user_id] ?? shortId(search.actor_user_id);
    chips.push({ label: `By ${person}`, remove: without("actor_user_id") });
  }
  if (search.client_id !== undefined && search.client_id !== "") {
    const application = names.clients[search.client_id] ?? shortId(search.client_id);
    chips.push({ label: `Through ${application}`, remove: without("client_id") });
  }

  return chips;
}
