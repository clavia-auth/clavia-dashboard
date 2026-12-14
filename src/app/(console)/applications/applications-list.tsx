import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { RelativeTime } from "@/components/app/relative-time";
import { Button, EmptyState, Pager } from "@/components/clavia";
import type { Client, ClientRegistrationAccess, Page } from "@/core/management/schemas";

import { ApplicationBadges } from "./application-badges";
import { KINDS, kindOf } from "./kinds";

/**
 * One page of applications as the list's card shows it: the table and its pager, or why there is nothing to show (no
 * applications yet, as an operator who can create one or one who cannot; none of that origin; or no match for the
 * search, with the way back).
 */
export function ApplicationsList({
  clients,
  search,
  registration,
  canCreate,
}: {
  clients: Page<Client>;
  search: string | undefined;
  registration: ClientRegistrationAccess | undefined;
  canCreate: boolean;
}) {
  if (clients.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState
          title="No match"
          action={<Button href={listHref(undefined, registration)}>Clear the search</Button>}
        >
          No application&apos;s name or client ID contains “{search}”.
        </EmptyState>
      );
    }
    if (registration !== undefined) {
      return (
        <EmptyState title="None of that origin" action={<Button href="/applications">Show every origin</Button>}>
          {registration === "open"
            ? "No application registered itself without an access token: none is unvetted."
            : "No application registered itself with an access token."}
        </EmptyState>
      );
    }

    return canCreate ? (
      <EmptyState title="No applications yet">
        Create the first one to sign people in through it, or to let a service call an API.
      </EmptyState>
    ) : (
      <EmptyState title="No applications yet">
        Applications appear here once someone registers them. Your roles do not grant{" "}
        <code className="cl-word">create:clients</code>, so you can&apos;t create one here.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">Applications, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Application</th>
              <th scope="col">Kind</th>
              <th scope="col">Facts</th>
              <th scope="col">Created</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {clients.items.map((client) => (
              <ApplicationRow key={client.client_id} client={client} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        path="/applications"
        query={{ q: search, registration }}
        page={clients.page}
        perPage={clients.per_page}
        total={clients.total}
      />
    </>
  );
}

function ApplicationRow({ client }: { client: Client }) {
  const href = `/applications/${encodeURIComponent(client.client_id)}` as Route;
  const kind = kindOf(client);

  return (
    <tr>
      <td>
        {/* The client ID is part of the link, so it is found by its ID as well as by its name. */}
        <Link href={href}>
          {client.name}
          <span className="cl-sub cl-mono">{client.client_id}</span>
        </Link>
      </td>
      <td className="cl-nowrap">
        {kind !== null ? (
          KINDS[kind].label
        ) : (
          <>
            <span aria-hidden="true">—</span>
            <span className="cl-sr-only">No grant yet</span>
          </>
        )}
      </td>
      <td>
        <ApplicationBadges client={client} />
      </td>
      <td className="cl-nowrap">
        <RelativeTime value={client.created_at} />
      </td>
      <td>
        {/* The same link as the name, for the pointer: hidden from assistive technology and the tab order. */}
        <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}

function listHref(search: string | undefined, registration: ClientRegistrationAccess | undefined): Route {
  const query = new URLSearchParams();
  if (search !== undefined) query.set("q", search);
  if (registration !== undefined) query.set("registration", registration);
  const qs = query.toString();

  return (qs === "" ? "/applications" : `/applications?${qs}`) as Route;
}
