import "server-only";

import type { Page } from "@/core/management/schemas";

import { load } from "./load";

/** The largest page the Management API serves. */
const PER_PAGE = 100;

/**
 * Every item of a list the Management API pages, for a view that shows them side by side (an API beside each machine
 * application's grant on it): page after page, up to `pages` of a hundred. `complete` is false when there were more,
 * so the view says it shows the first ones.
 */
export async function everyPage<T>(
  read: (page: number, perPage: number) => Promise<Page<T>>,
  pages = 5,
): Promise<{ items: T[]; complete: boolean }> {
  const items: T[] = [];
  for (let page = 1; page <= pages; page++) {
    const answer = await load(read(page, PER_PAGE));
    items.push(...answer.items);
    if (items.length >= answer.total || answer.items.length === 0) {
      return { items, complete: true };
    }
  }

  return { items, complete: false };
}

/**
 * Every item of a list the Management API pages, however many pages it takes, one page after the other: for a list
 * Clavia has already narrowed to what a view counts (the roles granting something on one API), where a cap would make
 * the count a floor.
 */
export async function allPages<T>(read: (page: number, perPage: number) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const answer = await load(read(page, PER_PAGE));
    items.push(...answer.items);
    if (items.length >= answer.total || answer.items.length === 0) {
      return items;
    }
  }
}
