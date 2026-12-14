"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { REGISTRATIONS } from "./registration";

/** Which applications the list shows by where they came from, kept in the URL (`?registration=`). */
export function RegistrationFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const choose = (value: string) => {
    const query = new URLSearchParams(params);
    query.delete("page");
    if (value === "") {
      query.delete("registration");
    } else {
      query.set("registration", value);
    }
    const qs = query.toString();
    startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
  };

  return (
    <select
      className="cl-select cl-filter"
      aria-label="Origin"
      aria-busy={pending}
      value={params.get("registration") ?? ""}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">Every origin</option>
      {REGISTRATIONS.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </select>
  );
}
