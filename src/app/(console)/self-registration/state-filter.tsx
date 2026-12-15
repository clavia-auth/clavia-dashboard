"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { STATE_FILTERS, TOKEN_STATES } from "./words";

/** Which access tokens the list shows by their state now, kept in the URL (`?state=`), which Clavia filters by. */
export function StateFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const choose = (value: string) => {
    const query = new URLSearchParams(params);
    query.delete("page");
    if (value === "") {
      query.delete("state");
    } else {
      query.set("state", value);
    }
    const qs = query.toString();
    startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
  };

  return (
    <select
      className="cl-select cl-filter"
      aria-label="State"
      aria-busy={pending}
      value={params.get("state") ?? ""}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">Any state</option>
      {STATE_FILTERS.map((state) => (
        <option key={state} value={state}>
          {TOKEN_STATES[state].label}
        </option>
      ))}
    </select>
  );
}
