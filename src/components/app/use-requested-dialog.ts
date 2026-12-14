"use client";

import { useSearchParams } from "next/navigation";

import { DIALOG_PARAMETER, requestedDialog, requestingDialog, withoutRequestedDialog } from "@/core/finder";

/**
 * The confirmation a page was asked to open by its address (`?do=rotate`), as the finder's actions ask: one this
 * page knows and the operator may open from its menu now, or null. `done` takes the request out of the address, so
 * a reload, or Back, does not open it again.
 *
 * Closing rewrites the address in place (`history.replaceState`), as `requestDialog` opens it: Next's router follows
 * the change, so `useSearchParams` loses `do`, without asking the server for the page again, adding an entry to the
 * history or scrolling. The address is read when the dialog closes, not when the page rendered: an action that
 * navigated away (deleting the account) has already left it, and nothing is written then.
 */
export function useRequestedDialog<T extends string>(
  known: readonly T[],
  allowed: (dialog: T) => boolean,
): [T | null, () => void] {
  const params = useSearchParams();
  const requested = requestedDialog(params.get(DIALOG_PARAMETER), known);

  const done = () => {
    const address = withoutRequestedDialog(window.location);
    if (address !== null) window.history.replaceState(null, "", address);
  };

  return [requested !== null && allowed(requested) ? requested : null, done];
}

/**
 * Ask this page's menu to open one of its confirmations, from elsewhere on the page (a card's button opening the
 * More menu's dialog): the same `?do=` the finder's links carry, written in place, so the menu opens it at once,
 * with no round trip to the server and no new entry in the history.
 */
export function requestDialog(dialog: string): void {
  window.history.replaceState(null, "", requestingDialog(window.location, dialog));
}
