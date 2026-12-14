import "server-only";

import { cache } from "react";

import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { queryFrom, type Search } from "./query";

/**
 * The page of events the address asks for, read once per request: the table and the export button both need it (the
 * button, its total). Keyed by the filters as JSON, since `cache` compares its arguments by identity.
 */
export const auditPage = cache(async (key: string) => {
  const { api } = await signedIn();

  return load(api.auditEvents.list(queryFrom(JSON.parse(key) as Search)));
});

/** The cache key of a search: its filters and page, in a fixed order. */
export function auditKey(search: Search): string {
  return JSON.stringify(Object.fromEntries(Object.entries(search).sort(([a], [b]) => a.localeCompare(b))));
}
