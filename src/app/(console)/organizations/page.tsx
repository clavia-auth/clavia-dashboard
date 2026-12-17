import type { Metadata } from "next";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { Card, pageFrom, SearchField, TableSkeleton } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { CreateOrganizationDialog } from "./create-organization-dialog";
import { OrganizationsList } from "./organizations-list";

export const metadata: Metadata = { title: "Organizations" };

const PER_PAGE = 25;

/**
 * The tenant's organizations, newest first: the companies its applications serve, each with its members. Clavia's list
 * searches the name and the display name.
 */
export default async function OrganizationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:organizations")) {
    return <Restricted scope="read:organizations" what="organizations" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;
  const canCreate = operator.can("create:organizations");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Organizations</h1>
          <p className="cl-head-desc">
            The companies your applications serve, and who belongs to each. A request can name one, and its tokens then
            say which.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <CreateOrganizationDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by name" />
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={3} rows={4} />}>
          <OrganizationsTable search={search} page={pageFrom(page)} canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function OrganizationsTable({
  search,
  page,
  canCreate,
}: {
  search: string | undefined;
  page: number;
  canCreate: boolean;
}) {
  const { api } = await signedIn();
  const organizations = await load(api.organizations.list({ search, page, perPage: PER_PAGE }));

  return <OrganizationsList organizations={organizations} search={search} canCreate={canCreate} />;
}
