import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Button, EmptyState, Pager } from "@/components/clavia";
import type { Organization, Page } from "@/core/management/schemas";

/**
 * One page of organizations as the list's card shows it: each one's display name and name, and when it was made; or no
 * match for the search, with the way back; or none yet, pointing at the head's button rather than repeating it.
 */
export function OrganizationsList({
  organizations,
  search,
  canCreate,
}: {
  organizations: Page<Organization>;
  search: string | undefined;
  canCreate: boolean;
}) {
  if (organizations.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState title="No match" action={<Button href="/organizations">Clear the search</Button>}>
          No organization&apos;s name contains “{search}”.
        </EmptyState>
      );
    }

    return canCreate ? (
      <EmptyState title="No organizations yet">
        Create one with Create organization, above, for each company your applications serve.
      </EmptyState>
    ) : (
      <EmptyState title="No organizations yet">
        Organizations appear here once an administrator creates them. Creating one needs{" "}
        <code className="cl-word">create:organizations</code>, which your roles do not grant.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Organizations, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Organization</th>
              <th scope="col">Created</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {organizations.items.map((organization) => {
              const href = `/organizations/${organization.id}` as Route;

              return (
                <tr key={organization.id}>
                  <td>
                    <Link href={href}>
                      {organization.display_name}
                      <span className="cl-sub cl-mono">{organization.name}</span>
                    </Link>
                  </td>
                  <td className="cl-nowrap">
                    <RelativeTime value={organization.created_at} />
                  </td>
                  <td>
                    <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
                      <ChevronRight size={16} aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager
        path="/organizations"
        query={{ q: search }}
        page={organizations.page}
        perPage={organizations.per_page}
        total={organizations.total}
      />
    </>
  );
}
