import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { EmptyState, StatusChip } from "@/components/clavia";
import { customDomainState, customDomainStateWord, MAX_CUSTOM_DOMAINS } from "@/core/custom-domains";
import type { CustomDomain } from "@/core/management/schemas";

/**
 * The custom domains as the list's card shows them: the domain and its issuer, its state, when it was added; or why
 * there are none. The head holds Add custom domain, so the empty list points at it rather than repeating it.
 */
export function CustomDomainsList({
  domains,
  canCreate,
  now,
}: {
  domains: readonly CustomDomain[];
  canCreate: boolean;
  now: number;
}) {
  if (domains.length === 0) {
    return canCreate ? (
      <EmptyState title="No custom domains yet">
        Add one with Add custom domain, above, to serve the sign-in pages on a domain of your own.
      </EmptyState>
    ) : (
      <EmptyState title="No custom domains yet">
        Custom domains appear here once an administrator adds them. Adding one needs{" "}
        <code className="cl-word">create:custom_domains</code>, which your roles do not grant.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Custom domains, by name</caption>
          <thead>
            <tr>
              <th scope="col">Domain</th>
              <th scope="col">State</th>
              <th scope="col">Added</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {domains.map((domain) => {
              const href = `/custom-domains/${domain.id}` as Route;

              return (
                <tr key={domain.id}>
                  <td>
                    <Link href={href}>
                      <span className="cl-mono cl-break">{domain.domain}</span>
                      <span className="cl-sub cl-mono cl-break">{domain.issuer}</span>
                    </Link>
                  </td>
                  <td>
                    <StatusChip state={customDomainState(domain, now).state}>
                      {customDomainStateWord(domain)}
                    </StatusChip>
                  </td>
                  <td className="cl-nowrap">
                    <RelativeTime value={domain.created_at} />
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
      <div className="cl-pager">
        <span>{`${domains.length} of ${MAX_CUSTOM_DOMAINS}`}</span>
      </div>
    </>
  );
}
