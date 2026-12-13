"use client";

import { Search as SearchIcon } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

/**
 * A search that drives the page's `?q=` as the operator types: debounced, back to page 1, the address kept
 * shareable. The field follows the address when something else changes it (a "Clear the search" link, Back), but
 * never while its own change is on the way, so nothing typed meanwhile is lost.
 */
export function useSearchQuery(): { value: string; pending: boolean; search: (next: string, delay: number) => void } {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [value, setValue] = useState(q);
  // The `q` this field last asked for or saw. Set in the same transition as the navigation, so the two arrive together.
  const [expected, setExpected] = useState(q);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (q !== expected && !pending) {
    setExpected(q);
    setValue(q);
  }

  const search = (next: string, delay: number) => {
    setValue(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const wanted = next.trim();
      const query = new URLSearchParams(params);
      query.delete("page");
      if (wanted === "") {
        query.delete("q");
      } else {
        query.set("q", wanted);
      }
      const qs = query.toString();
      startTransition(() => {
        setExpected(wanted);
        router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false });
      });
    }, delay);
  };

  return { value, pending, search };
}

/** The search of a list's toolbar: what it searches is its label, so say exactly that ("Search by email"). */
export function SearchField({ label }: { label: string }) {
  const { value, pending, search } = useSearchQuery();

  return (
    <div className="cl-search">
      <SearchIcon size={15} aria-hidden="true" />
      <input
        className="cl-input"
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        maxLength={200}
        aria-busy={pending}
        onChange={(event) => search(event.target.value, 250)}
      />
    </div>
  );
}
