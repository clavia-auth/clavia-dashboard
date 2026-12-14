"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { KIND_LABELS } from "@/core/connections";
import type { ConnectionStrategy } from "@/core/management/schemas";

/** Which kind of sign-in method the list shows, as `?kind=`: the address stays shareable, the search kept. */
export function KindFilter({ value }: { value: ConnectionStrategy | undefined }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  return (
    <select
      className="cl-select"
      aria-label="Kind"
      value={value ?? ""}
      aria-busy={pending}
      onChange={(event) => {
        const query = new URLSearchParams(params);
        if (event.target.value === "") {
          query.delete("kind");
        } else {
          query.set("kind", event.target.value);
        }
        const qs = query.toString();
        startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
      }}
    >
      <option value="">Every kind</option>
      {Object.entries(KIND_LABELS).map(([kind, label]) => (
        <option key={kind} value={kind}>
          {label}
        </option>
      ))}
    </select>
  );
}
