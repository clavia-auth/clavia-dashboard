import { Download, X } from "lucide-react";
import Link from "next/link";

import { AuditLogTable } from "@/components/audit/audit-log";
import { MAX_EXPORTED_EVENTS } from "@/components/audit/csv";
import { auditRow } from "@/components/audit/rows";
import { Button, EmptyState, Pager } from "@/components/clavia";
import { auditNames } from "@/server/audit-names";
import { signedIn } from "@/server/operator";

import { filterChips } from "./chips";
import { auditPage } from "./data";
import { filterQuery, isFiltered, type Search } from "./query";

/** The page of events the filters ask for, as the table and its pager; or why there is none. */
export async function Events({ search, searchKey }: { search: Search; searchKey: string }) {
  const { api, operator } = await signedIn();
  const events = await auditPage(searchKey);

  if (events.total === 0) {
    return isFiltered(search) ? (
      <EmptyState title="Nothing matches" action={<Button href="/audit">Clear filters</Button>}>
        No event matches these filters. A longer period, or fewer filters, may find what you are looking for.
      </EmptyState>
    ) : (
      <EmptyState title="Nothing recorded yet">
        Clavia records every sign-in, token and change here as it happens.
      </EmptyState>
    );
  }
  const names = await auditNames(events.items, api, operator);

  return (
    <>
      <AuditLogTable rows={events.items.map((event) => auditRow(event, names))} caption="Audit events, newest first" />
      <Pager
        path="/audit"
        query={{ ...search, page: undefined }}
        page={events.page}
        perPage={events.per_page}
        total={events.total}
      />
    </>
  );
}

/** The filters no select shows (the subject, the person, the application), as chips, and the way back to everything. */
export async function FilterChips({ search }: { search: Search }) {
  if (!isFiltered(search)) return null;
  const { api, operator } = await signedIn();
  const target =
    search.target_type !== undefined && search.target_id !== undefined
      ? { type: search.target_type, id: search.target_id }
      : undefined;
  const names = await auditNames([], api, operator, {
    users: search.actor_user_id !== undefined ? [search.actor_user_id] : [],
    clients: search.client_id !== undefined ? [search.client_id] : [],
    target,
  });
  const chips = filterChips(search, names);

  return (
    <div className="cl-chips">
      {chips.map((chip) => (
        <span key={chip.remove} className="cl-badge cl-filter-chip">
          {chip.label}
          <Link href={chip.remove} aria-label={`Remove the filter ${chip.label}`} scroll={false}>
            <X size={13} aria-hidden="true" />
          </Link>
        </span>
      ))}
      <Link href="/audit" className="cl-chips-clear" scroll={false}>
        Clear filters
      </Link>
    </div>
  );
}

/**
 * Export CSV: every event the filters match, through the export route. It is a download, so a plain link with the
 * base path, never a client navigation. Past {@link MAX_EXPORTED_EVENTS} the route refuses, and the button says so
 * before it is clicked.
 */
export async function ExportButton({ search, searchKey }: { search: Search; searchKey: string }) {
  const events = await auditPage(searchKey);
  if (events.total <= MAX_EXPORTED_EVENTS) return <ExportLink search={search} />;

  return (
    <>
      <span id="export-limit" className="cl-field-help">
        {`${events.total.toLocaleString("en")} events: an export holds ${MAX_EXPORTED_EVENTS.toLocaleString("en")} at most. Narrow the period or the filters.`}
      </span>
      <button type="button" className="cl-btn cl-btn-secondary cl-btn-sm" disabled aria-describedby="export-limit">
        <Download size={15} aria-hidden="true" />
        Export CSV
      </button>
    </>
  );
}

export function ExportLink({ search }: { search: Search }) {
  return (
    <a className="cl-btn cl-btn-secondary cl-btn-sm" href={`/dashboard/audit/export${filterQuery(search)}`} download>
      <Download size={15} aria-hidden="true" />
      Export CSV
    </a>
  );
}
