/**
 * The rules behind the Clavia components, apart from React so they are tested on their own.
 */

/** The four states. Each always shows a word and a shape, never colour alone. */
export const STATES = {
  "in-place": { label: "In place", icon: "check" },
  attention: { label: "Needs attention", icon: "alert" },
  recommended: { label: "Recommended", icon: "info" },
  irreversible: { label: "Cannot be undone", icon: "trash" },
} as const;

export type State = keyof typeof STATES;

export function isState(value: string): value is State {
  return Object.hasOwn(STATES, value);
}

/**
 * Whether a confirmation may go ahead: always without a word to type, and only once the word is typed
 * exactly otherwise. Exactly means case and spaces too: the word is the thing's own name, and a near
 * match is how the wrong thing gets deleted.
 */
export function canConfirm(word: string | undefined, typed: string): boolean {
  return !word || typed === word;
}

/**
 * A secret as it shows before it is revealed: its first six and last four characters around a run of
 * dots, so the operator can tell two secrets apart without the secret being on screen. A short value
 * shows nothing of itself.
 */
export function maskSecret(value: string): string {
  if (value.length <= 10) return "•".repeat(8);
  return value.slice(0, 6) + "•".repeat(Math.max(8, value.length - 10)) + value.slice(-4);
}

/**
 * A value copied character for character (a secret, an ID), cut into the parts it is printed in: each run of
 * hyphens together with the character after it, and the text between. Kept together, a hyphen never ends a line, where
 * it would read as hyphenation rather than part of the value. Joined, the parts are the value.
 */
export function verbatimParts(value: string): string[] {
  return value.split(/(-+.?)/u).filter((part) => part !== "");
}

/**
 * Where a pager's link goes: the list's path with its query kept, only `page` changed, so a search survives paging.
 * Page 1 is the bare path, and an empty value is left out.
 */
export function pageHref(path: string, query: Readonly<Record<string, string | undefined>>, target: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "" && key !== "page") {
      search.set(key, value);
    }
  }
  if (target > 1) {
    search.set("page", String(target));
  }
  const qs = search.toString();

  return qs === "" ? path : `${path}?${qs}`;
}

/** What a pager says of the page it is on: "26–50 of 213", or "No results". */
export function pageSummary(page: number, perPage: number, total: number): string {
  if (total === 0) return "No results";
  const first = (page - 1) * perPage + 1;
  const last = Math.min(total, page * perPage);

  return `${first.toLocaleString("en")}–${last.toLocaleString("en")} of ${total.toLocaleString("en")}`;
}

/** How many pages a list of `total` makes, at least one. */
export function pageCount(perPage: number, total: number): number {
  return Math.max(1, Math.ceil(total / perPage));
}

/** A page number from the query: a positive integer, else 1. */
export function pageFrom(value: string | string[] | undefined): number {
  const page = Number(Array.isArray(value) ? value[0] : value);

  return Number.isInteger(page) && page > 0 ? page : 1;
}
