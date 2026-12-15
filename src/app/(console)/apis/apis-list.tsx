import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Badge, Button, EmptyState, Pager } from "@/components/clavia";
import type { Page, ResourceServer } from "@/core/management/schemas";

/**
 * One page of APIs as the list's card shows it: the table (name and audience, how many permissions, its facts) and its
 * pager, or why there is nothing to show (none yet, as an operator who can create one or one who cannot; or no match
 * for the search, with the way back). Creating one is the page head's button alone: the empty list says what to do, and
 * never offers it a second time.
 */
export function ApisList({
  apis,
  search,
  canCreate,
}: {
  apis: Page<ResourceServer>;
  search: string | undefined;
  canCreate: boolean;
}) {
  if (apis.total === 0) {
    if (search !== undefined) {
      return (
        <EmptyState title="No match" action={<Button href="/apis">Clear the search</Button>}>
          No API&apos;s name or audience contains “{search}”.
        </EmptyState>
      );
    }

    return canCreate ? (
      <EmptyState title="No APIs yet">
        Create the first, define its permissions, then decide who may get a token for it.
      </EmptyState>
    ) : (
      <EmptyState title="No APIs yet">
        APIs appear here once an administrator registers them. Your roles do not grant{" "}
        <code className="cl-word">create:resource_servers</code>, so you can&apos;t add one here.
      </EmptyState>
    );
  }

  return (
    <>
      <div className="cl-table-wrap">
        <table className="cl-table">
          <caption className="cl-sr-only">APIs, newest first</caption>
          <thead>
            <tr>
              <th scope="col">API</th>
              <th scope="col" className="cl-num">
                Permissions
              </th>
              <th scope="col">Facts</th>
              <th scope="col">
                <span className="cl-sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {apis.items.map((api) => (
              <ApiRow key={api.id} api={api} />
            ))}
          </tbody>
        </table>
      </div>
      <Pager path="/apis" query={{ q: search }} page={apis.page} perPage={apis.per_page} total={apis.total} />
    </>
  );
}

/** What the list says of an API at a glance: the server's own, or whether it enforces roles, its format, whom it admits. */
export function factsOf(api: ResourceServer): { label: string; outline: boolean }[] {
  if (api.is_system) {
    return [{ label: "System", outline: true }];
  }

  return [
    ...(api.enforce_policies ? [{ label: "Roles enforced", outline: false }] : []),
    { label: api.access_token_format === "jwt" ? "JWT" : "Opaque", outline: false },
    ...(api.user_access === "granted" ? [{ label: "Only granted applications", outline: false }] : []),
  ];
}

function ApiRow({ api }: { api: ResourceServer }) {
  const href = `/apis/${api.id}` as Route;

  return (
    <tr>
      <td>
        <Link href={href}>
          {api.name}
          <span className="cl-sub cl-mono cl-break">{api.identifier}</span>
        </Link>
      </td>
      <td className="cl-num">{api.permissions.length}</td>
      <td>
        <span className="cl-badges">
          {factsOf(api).map((fact) => (
            <Badge key={fact.label} outline={fact.outline}>
              {fact.label}
            </Badge>
          ))}
        </span>
      </td>
      <td>
        <Link href={href} className="cl-row-open" aria-hidden="true" tabIndex={-1}>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </td>
    </tr>
  );
}
