import type { Metadata } from "next";
import { Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card, SearchField } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { ApisList } from "./apis-list";
import { CreateApiDialog } from "./create-api-dialog";

export const metadata: Metadata = { title: "APIs" };

const PER_PAGE = 25;

/**
 * Every API, newest first, a page at a time: what tokens are issued for (OAuth's resource servers). Clavia's list
 * searches the name and the audience.
 */
export default async function ApisPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { operator } = await signedIn();
  if (!operator.can("read:resource_servers")) {
    return <Restricted scope="read:resource_servers" what="APIs" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;
  const canCreate = operator.can("create:resource_servers");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">APIs</h1>
          <p className="cl-head-desc">
            What tokens are issued for, also called resource servers in OAuth. Each API defines its permissions; roles
            and grants hand them out.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <CreateApiDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by name or audience" />
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={4} rows={5} />}>
          <ApisTable search={search} page={pageFrom(page)} canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function ApisTable({
  search,
  page,
  canCreate,
}: {
  search: string | undefined;
  page: number;
  canCreate: boolean;
}) {
  const { api } = await signedIn();
  const apis = await load(api.resourceServers.list({ search, page, perPage: PER_PAGE }));

  return <ApisList apis={apis} search={search} canCreate={canCreate} />;
}
