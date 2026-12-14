import type { Metadata } from "next";
import { Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card, SearchField } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { CreateRoleDialog } from "./create-role-dialog";
import { RolesList } from "./roles-list";

export const metadata: Metadata = { title: "Roles" };

const PER_PAGE = 25;

/**
 * Every role, newest first, a page at a time. Clavia's list searches the name and the description, and gives neither
 * a role's permissions nor its holders: the list shows what it gives, never one call per row.
 */
export default async function RolesPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { operator } = await signedIn();
  if (!operator.can("read:roles")) {
    return <Restricted scope="read:roles" what="roles" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;
  const canCreate = operator.can("create:roles");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Roles</h1>
          <p className="cl-head-desc">
            How people come to hold an API&apos;s permissions. On an API that enforces roles, a person&apos;s token
            carries what their roles grant.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <CreateRoleDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by name or description" />
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={4} rows={6} />}>
          <RolesTable search={search} page={pageFrom(page)} canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function RolesTable({
  search,
  page,
  canCreate,
}: {
  search: string | undefined;
  page: number;
  canCreate: boolean;
}) {
  const { api } = await signedIn();
  const roles = await load(api.roles.list({ search, page, perPage: PER_PAGE }));

  return <RolesList roles={roles} search={search} canCreate={canCreate} />;
}
