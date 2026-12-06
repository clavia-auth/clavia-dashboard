"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";

import { REGISTRATIONS } from "./registration";

const ALL = "all";

/** Which applications the list shows by how they came in, kept in the URL (`?registration=`). */
export function RegistrationFilter() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const choose = (value: string) => {
    const query = new URLSearchParams(params);
    query.delete("page");
    if (value === ALL) {
      query.delete("registration");
    } else {
      query.set("registration", value);
    }
    const qs = query.toString();
    startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
  };

  return (
    <div className="flex items-center gap-2">
      <Select value={params.get("registration") ?? ALL} onValueChange={choose}>
        <SelectTrigger className="w-64" aria-label="Registration">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Every application</SelectItem>
          {REGISTRATIONS.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {pending ? <Spinner /> : null}
    </div>
  );
}
