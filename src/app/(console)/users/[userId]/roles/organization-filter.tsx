"use client";

import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

/**
 * Whose permissions the card lists: everywhere, or within one of the person's organizations, where the roles given
 * there count too. Kept in the URL (`?organization=`), which Clavia filters by.
 */
export function OrganizationFilter({ organizations }: { organizations: readonly { id: string; name: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const choose = (value: string) => {
    const query = new URLSearchParams(params);
    if (value === "") {
      query.delete("organization");
    } else {
      query.set("organization", value);
    }
    const qs = query.toString();
    startTransition(() => router.replace((qs === "" ? pathname : `${pathname}?${qs}`) as Route, { scroll: false }));
  };

  return (
    <select
      className="cl-select cl-filter"
      aria-label="Within"
      aria-busy={pending}
      value={params.get("organization") ?? ""}
      onChange={(event) => choose(event.target.value)}
    >
      <option value="">Everywhere</option>
      {organizations.map((organization) => (
        <option key={organization.id} value={organization.id}>
          Within {organization.name}
        </option>
      ))}
    </select>
  );
}
