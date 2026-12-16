import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Button, EmptyState, Pager } from "@/components/clavia";
import type { Page, Tenant } from "@/core/management/schemas";

/**
 * One page of tenants as the list's card shows it: each one's name and slug, its issuer, its two hosts and when it was
 * made; or no match for the search, with the way back. The list is never empty otherwise: the system tenant is in it.
 */
export function TenantsList({ tenants, search }: { tenants: Page<Tenant>; search: string | undefined }) {
  if (tenants.total === 0) {
    return (
      <EmptyState title="No match" action={<Button href="/tenants">Clear the search</Button>}>
        No tenant&apos;s slug or name contains “{search ?? ""}”.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Tenants, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Tenant</th>
              <th scope="col">Issuer</th>
              <th scope="col">Hosts</th>
              <th scope="col">Created</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tenants.items.map((tenant) => (
              <TenantRow key={tenant.id} tenant={tenant} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        path="/tenants"
        query={{ q: search }}
        page={tenants.page}
        perPage={tenants.per_page}
        total={tenants.total}
      />
    </>
  );
}

function TenantRow({ tenant }: { tenant: Tenant }) {
  const href = `/tenants/${tenant.id}` as Route;

  return (
    <tr>
      <td>
        <Link href={href}>
          {tenant.name}
          <span className="cl-sub cl-mono">{tenant.slug ?? "No slug: the instance's own"}</span>
        </Link>
        {tenant.system ? (
          <>
            {" "}
            <Badge outline>System</Badge>
          </>
        ) : null}
      </td>
      <td className="cl-mono cl-break">{tenant.issuer}</td>
      <td>
        <span className="cl-mono cl-break">{tenant.hosts.auth}</span>
        <span className="cl-sub cl-mono cl-break">{tenant.hosts.management}</span>
      </td>
      <td className="cl-nowrap">
        <RelativeTime value={tenant.created_at} />
      </td>
      <td>
        <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
