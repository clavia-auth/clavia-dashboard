import type { Metadata } from "next";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { AuditFilters } from "./audit-filters";
import { auditKey } from "./data";
import { Events, ExportButton, ExportLink, FilterChips } from "./events";
import type { Search } from "./query";

export const metadata: Metadata = { title: "Audit log" };

/**
 * Everything Clavia recorded, newest first, fifty at a time: filtered by kind of event, outcome and period (and by
 * what another page put in the address, shown as chips), exported as CSV with the same filters.
 */
export default async function AuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { operator } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return <Restricted scope="read:audit_events" what="the audit trail" />;
  }
  const search = await searchParams;
  const key = auditKey(search);

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Audit log</h1>
          <p className="cl-head-desc">
            Everything recorded: sign-ins and refusals, tokens, consents, and every change to people, applications,
            settings and keys. Who did it, to what, and from where.
          </p>
        </div>
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <AuditFilters />
          <div className="cl-toolbar-end">
            <Suspense fallback={<ExportLink search={search} />}>
              <ExportButton search={search} searchKey={key} />
            </Suspense>
          </div>
        </div>
        <Suspense key={`chips:${key}`} fallback={null}>
          <FilterChips search={search} />
        </Suspense>
        <Suspense key={key} fallback={<TableSkeleton columns={6} rows={10} />}>
          <Events search={search} searchKey={key} />
        </Suspense>
      </Card>
    </>
  );
}
