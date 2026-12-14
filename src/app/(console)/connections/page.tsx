import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, Notice, SearchField } from "@/components/clavia";
import { applicationsOffering, isKind, methodState } from "@/core/connections";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ConnectionsList, type MethodRow } from "./connections-list";
import { KindFilter } from "./kind-filter";

export const metadata: Metadata = { title: "Sign-in methods" };

/**
 * Every sign-in method there is. Clavia gives the whole list at once, never paged, so the search by name and the
 * filter by kind run here, over all of it. How many applications offer each is read once from the applications,
 * with `read:clients`; how many people belong to each the API does not say without a call per method, so it is left
 * out.
 */
export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; kind?: string }>;
}) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:connections")) {
    return <Restricted scope="read:connections" what="sign-in methods" />;
  }
  const { q, kind } = await searchParams;
  const search = q?.trim().toLowerCase() || undefined;
  const filter = kind !== undefined && isKind(kind) ? kind : undefined;
  const [connections, clients] = await Promise.all([
    load(api.connections.list()),
    operator.can("read:clients") ? everyPage((page, perPage) => api.clients.list({ page, perPage })) : null,
  ]);
  const rows: MethodRow[] = connections
    .filter((connection) => filter === undefined || connection.strategy === filter)
    .filter(
      (connection) =>
        search === undefined ||
        connection.name.includes(search) ||
        connection.display_name.toLowerCase().includes(search),
    )
    .map((connection) => ({
      connection,
      applications: clients === null ? null : applicationsOffering(clients.items, connection.name).length,
    }));
  const needsSetup = connections.some((connection) => methodState(connection) === "needs-setup");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Sign-in methods</h1>
          <p className="cl-head-desc">
            The ways people sign in. Every account belongs to one; each application offers the ones you switch on for
            it.
          </p>
        </div>
        {operator.can("create:connections") ? (
          <div className="cl-head-actions">
            <Button variant="primary" href="/connections/new">
              <Plus size={15} aria-hidden="true" />
              Add sign-in method
            </Button>
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by name" />
          <KindFilter value={filter} />
        </div>
        <ConnectionsList
          rows={rows}
          total={connections.length}
          filtered={search !== undefined || filter !== undefined}
        />
      </Card>
      {needsSetup ? (
        <Notice title="“Needs setup”">
          means switched on but unable to work yet: a social provider without its credentials on the server, email codes
          without mail, an OpenID Connect provider whose secret no longer reads. Nobody signs in through it until it is
          completed.
        </Notice>
      ) : null}
    </>
  );
}
