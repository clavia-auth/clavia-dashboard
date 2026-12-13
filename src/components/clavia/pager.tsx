import type { Route } from "next";

import { Button } from "./button";
import { pageCount, pageHref, pageSummary } from "./rules";

/**
 * The foot of a list: where this page sits ("26–50 of 213") and the pages either side, as links that keep the
 * list's query. A page that does not exist is a disabled button, never a link to nowhere.
 */
export function Pager({
  path,
  query,
  page,
  perPage,
  total,
}: {
  path: string;
  query: Readonly<Record<string, string | undefined>>;
  page: number;
  perPage: number;
  total: number;
}) {
  const pages = pageCount(perPage, total);

  return (
    <nav className="cl-pager" aria-label="Pages">
      <span aria-live="polite">{pageSummary(page, perPage, total)}</span>
      <div className="cl-pager-links">
        <PageLink target={page > 1 ? (pageHref(path, query, page - 1) as Route) : null}>Previous</PageLink>
        <PageLink target={page < pages ? (pageHref(path, query, page + 1) as Route) : null}>Next</PageLink>
      </div>
    </nav>
  );
}

function PageLink({ target, children }: { target: Route | null; children: string }) {
  return target === null ? (
    <Button size="sm" disabled>
      {children}
    </Button>
  ) : (
    <Button size="sm" href={target} scroll={false}>
      {children}
    </Button>
  );
}
