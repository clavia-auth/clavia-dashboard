import type { Route } from "next";

import { Button } from "@/components/clavia";

/**
 * Paging for what the decision engine pages by token: it gives the next page's token and no total,
 * so a list goes forward one page at a time, or back to the first. The current query is kept.
 */
export function TokenPager({
  path,
  query,
  current,
  next,
  count,
}: {
  path: string;
  query: Readonly<Record<string, string | undefined>>;
  /** The token this page was read with; undefined on the first. */
  current: string | undefined;
  next: string | undefined;
  /** How many items this page holds. */
  count: number;
}) {
  const href = (token: string | undefined) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") {
        search.set(key, value);
      }
    }
    if (token !== undefined) {
      search.set("page_token", token);
    }
    const qs = search.toString();

    return (qs === "" ? path : `${path}?${qs}`) as Route;
  };

  return (
    <nav className="cl-pager" aria-label="Pages">
      <span aria-live="polite">
        {count.toLocaleString("en")} on this page{next === undefined ? ", the last" : ""}
      </span>
      {current !== undefined || next !== undefined ? (
        <div className="cl-pager-links">
          {current !== undefined ? (
            <Button size="sm" href={href(undefined)} scroll={false}>
              First page
            </Button>
          ) : null}
          {next !== undefined ? (
            <Button size="sm" href={href(next)} scroll={false}>
              Next page
            </Button>
          ) : null}
        </div>
      ) : null}
    </nav>
  );
}
