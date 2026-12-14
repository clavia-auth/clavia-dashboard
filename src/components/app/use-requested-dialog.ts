"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { requestedDialog } from "@/core/finder";

/**
 * The confirmation a page was asked to open by its address (`?do=rotate`), as the finder's actions ask: one this
 * page knows and the operator may open from its menu now, or null. `done` takes the request out of the address, so
 * a reload, or Back, does not open it again.
 */
export function useRequestedDialog<T extends string>(
  known: readonly T[],
  allowed: (dialog: T) => boolean,
): [T | null, () => void] {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const requested = requestedDialog(params.get("do"), known);

  const done = () => {
    if (params.get("do") === null) return;
    const rest = new URLSearchParams(params);
    rest.delete("do");
    const query = rest.toString();
    router.replace((query === "" ? pathname : `${pathname}?${query}`) as Route, { scroll: false });
  };

  return [requested !== null && allowed(requested) ? requested : null, done];
}

/**
 * Ask this page's menu to open one of its confirmations, from elsewhere on the page (a card's button opening the
 * More menu's dialog): the same `?do=` the finder's links carry, written in place, so the menu opens it at once,
 * with no round trip to the server and no new entry in the history.
 */
export function requestDialog(dialog: string): void {
  const params = new URLSearchParams(window.location.search);
  params.set("do", dialog);
  window.history.replaceState(null, "", `?${params.toString()}`);
}
