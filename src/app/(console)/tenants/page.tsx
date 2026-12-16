import type { Metadata } from "next";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { Card, pageFrom, SearchField, TableSkeleton } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { CreateTenantDialog } from "./create-tenant-dialog";
import { TenantsList } from "./tenants-list";

export const metadata: Metadata = { title: "Tenants" };

const PER_PAGE = 25;

/**
 * Every tenant of this instance, newest first, the system tenant among them: the system tenant's Management API alone
 * lists them (`read:tenants`), so only its operators reach this page. Clavia's list searches the slug and the name.
 */
export default async function TenantsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { operator } = await signedIn();
  if (!operator.can("read:tenants")) {
    return <Restricted scope="read:tenants" what="tenants" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Tenants</h1>
          <p className="cl-head-desc">
            Identity providers this instance runs, each with its own accounts, applications, keys and audit log, its own
            issuer and hosts. Each is administered through its own Management API.
          </p>
        </div>
        {operator.can("create:tenants") ? (
          <div className="cl-head-actions">
            <CreateTenantDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by slug or name" />
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={5} rows={4} />}>
          <TenantsTable search={search} page={pageFrom(page)} />
        </Suspense>
      </Card>
    </>
  );
}

async function TenantsTable({ search, page }: { search: string | undefined; page: number }) {
  const { api } = await signedIn();
  const tenants = await load(api.tenants.list({ search, page, perPage: PER_PAGE }));

  return <TenantsList tenants={tenants} search={search} />;
}
