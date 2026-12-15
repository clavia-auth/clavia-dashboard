import type { Route } from "next";

import type { AuditEvent } from "@/core/management/schemas";

import { actorName, shortId } from "./actor";
import { describeEvent, detailLabel, detailValue, targetHref, targetLabel } from "./describe";
import { eventMark, type EventMark, REFUSALS } from "./marks";
import type { AuditNames } from "./names";

/** Something an event names: in words, where it lives in the dashboard if anywhere, and a second line saying what it is. */
export type Named = Readonly<{ label: string; href: Route | null; sub: string | null; mono: boolean }>;

/** A link to the audit log filtered on one thing the event names. */
export type Everything = Readonly<{ label: string; href: Route }>;

/**
 * One event as the audit log shows it: a row (when, the event's mark, who, to what, from where) and the detail its
 * dialog opens on. Worked out on the server, where the names are, and handed to the browser as plain data.
 */
export type AuditRow = Readonly<{
  id: string;
  type: string;
  label: string;
  occurredAt: string;
  outcome: AuditEvent["outcome"];
  mark: EventMark;
  who: Named;
  through: Named | null;
  target: Named | null;
  from: string | null;
  browser: string | null;
  details: readonly Readonly<{ name: string; value: string }>[];
  everything: readonly Everything[];
}>;

function named(label: string | undefined, id: string, href: Route | null, sub: string | null): Named {
  return { label: label ?? shortId(id), href, sub, mono: label === undefined };
}

function application(clientId: string, names: AuditNames, sub: string | null): Named {
  return named(names.clients[clientId], clientId, `/applications/${encodeURIComponent(clientId)}` as Route, sub);
}

/** The name an operator knows a target by, where the page read it; a sign-in method is named by its id. */
function targetName(type: string, id: string, names: AuditNames): string | undefined {
  switch (type) {
    case "user":
      return names.users[id];
    case "client":
      return names.clients[id];
    case "role":
      return names.roles[id];
    case "resource_server":
      return names.resourceServers[id];
    case "webhook":
      return names.webhooks[id];
    case "connection":
      return id;
    default:
      return undefined;
  }
}

/**
 * Who acted, named as every list names them (`actorName()`), with a link where they have a page and a line under it: why
 * a sign-in was refused, that an application acted as itself, the directory's provisioning token, or what Clavia acting
 * means.
 */
function whoActed(event: AuditEvent, names: AuditNames): Named {
  const { actor } = event;
  const { label, mono } = actorName(actor, names);
  const refusal =
    event.type === "authentication.failed" && typeof event.details.reason === "string"
      ? (REFUSALS[event.details.reason] ?? event.details.reason)
      : null;
  const who = (href: Route | null, sub: string | null): Named => ({ label, href, sub, mono });
  switch (actor.kind) {
    case "person":
      return who(actor.user_id !== null ? (`/users/${encodeURIComponent(actor.user_id)}` as Route) : null, refusal);
    case "application":
      return actor.client_id !== null
        ? who(`/applications/${encodeURIComponent(actor.client_id)}` as Route, "Acting as itself")
        : who(null, null);
    case "provisioning":
      return who(
        null,
        actor.provisioning_token_id !== null ? `Provisioning token ${shortId(actor.provisioning_token_id)}` : null,
      );
    case "system":
      return who(null, "From the shell, or on its own");
    case "anonymous":
      return who(null, refusal);
  }
}

/** Every event of the target, of the person who acted, and of the application they acted through. */
function everything(event: AuditEvent, who: Named, through: Named | null, target: Named | null): Everything[] {
  const links: Everything[] = [];
  if (event.target !== null && target !== null) {
    const query = new URLSearchParams({ target_type: event.target.type, target_id: event.target.id });
    links.push({ label: `Everything about ${target.label}`, href: `/audit?${query.toString()}` as Route });
  }
  if (event.actor.kind === "person" && event.actor.user_id !== null) {
    const query = new URLSearchParams({ actor_user_id: event.actor.user_id });
    links.push({ label: `Everything by ${who.label}`, href: `/audit?${query.toString()}` as Route });
  }
  if (event.actor.client_id !== null) {
    const query = new URLSearchParams({ client_id: event.actor.client_id });
    links.push({ label: `Everything through ${(through ?? who).label}`, href: `/audit?${query.toString()}` as Route });
  }

  return links;
}

/** An event as a row of the audit log, and the detail its dialog shows. */
export function auditRow(event: AuditEvent, names: AuditNames): AuditRow {
  const who = whoActed(event, names);
  const through =
    event.actor.client_id !== null && event.actor.kind !== "application"
      ? application(event.actor.client_id, names, null)
      : null;
  const target =
    event.target === null
      ? null
      : named(
          targetName(event.target.type, event.target.id, names),
          event.target.id,
          targetHref(event.target.type, event.target.id, event.details),
          targetLabel(event.target.type),
        );

  return {
    id: event.id,
    type: event.type,
    label: describeEvent(event.type).label,
    occurredAt: event.occurred_at,
    outcome: event.outcome,
    mark: eventMark(event),
    who: through !== null && who.sub === null ? { ...who, sub: `Through ${through.label}` } : who,
    through,
    target,
    from: event.client_address,
    browser: event.user_agent,
    details: Object.entries(event.details ?? {}).map(([name, value]) => ({
      name: detailLabel(name),
      value: detailValue(value),
    })),
    everything: everything(event, who, through, target),
  };
}
