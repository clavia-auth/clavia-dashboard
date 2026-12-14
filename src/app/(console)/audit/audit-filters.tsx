"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { ALL_EVENT_TYPES, describeEvent, isEventType, PERIODS } from "@/components/audit/describe";
import { EVENT_CATEGORIES } from "@/components/audit/filters";

const GROUPS = Map.groupBy(ALL_EVENT_TYPES, (type) => describeEvent(type).group);

/**
 * The value of the Event filter: a kind of event (`event:keys`), one type (`type:user.created`), or every event (""). A
 * kind and a type exclude each other, so choosing one clears the other.
 */
function eventValue(params: URLSearchParams): string {
  const event = params.get("event");
  if (event !== null && EVENT_CATEGORIES.some((category) => category.key === event)) return `event:${event}`;
  const type = params.get("type");

  // A type the dashboard does not know is not applied (`queryFrom`), so the filter does not claim it is.
  return type !== null && isEventType(type) ? `type:${type}` : "";
}

/**
 * The audit log's Event, Outcome and Period filters: native selects, kept in the URL so a filtered view can be shared
 * or bookmarked, each change back on page 1. Every option is one Clavia applies: the kinds of event are lists of types
 * it filters on, never a page filtered in the browser. Any time is the default, so a link from another page (a user's
 * Activity) shows everything about its subject.
 */
export function AuditFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const set = (changes: Record<string, string | null>) => {
    const query = new URLSearchParams(params);
    query.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === "") {
        query.delete(key);
      } else {
        query.set(key, value);
      }
    }
    const qs = query.toString();
    startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
  };
  const chooseEvent = (value: string) => {
    const colon = value.indexOf(":");
    const kind = value.slice(0, colon);
    const name = value.slice(colon + 1);
    set({ event: kind === "event" ? name : null, type: kind === "type" ? name : null });
  };

  return (
    <>
      <select
        className="cl-select cl-filter"
        aria-label="Event"
        aria-busy={pending}
        value={eventValue(params)}
        onChange={(event) => chooseEvent(event.target.value)}
      >
        <option value="">Every event</option>
        {EVENT_CATEGORIES.map((category) => (
          <option key={category.key} value={`event:${category.key}`}>
            {category.label}
          </option>
        ))}
        {[...GROUPS.entries()].map(([group, types]) => (
          <optgroup key={group} label={group}>
            {types.map((known) => (
              <option key={known} value={`type:${known}`}>
                {describeEvent(known).label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <select
        className="cl-select cl-filter"
        aria-label="Outcome"
        aria-busy={pending}
        value={params.get("outcome") ?? ""}
        onChange={(event) => set({ outcome: event.target.value })}
      >
        <option value="">Any outcome</option>
        <option value="success">Succeeded</option>
        <option value="failure">Failed</option>
      </select>
      <select
        className="cl-select cl-filter"
        aria-label="Period"
        aria-busy={pending}
        value={params.get("period") ?? ""}
        onChange={(event) => set({ period: event.target.value })}
      >
        {Object.entries(PERIODS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
        <option value="">Any time</option>
      </select>
    </>
  );
}
