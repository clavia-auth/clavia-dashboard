import type { Metadata } from "next";
import { Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Card, SearchField } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { CreateUserDialog } from "./create-user-dialog";
import { UsersList } from "./users-list";

export const metadata: Metadata = { title: "Users" };

const PER_PAGE = 25;

/**
 * Everyone who can sign in, newest first, a page at a time. Clavia's list searches the address only, and takes no
 * filter by sign-in method or status: the page offers what the API does, never a filter of one page in the browser.
 */
export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:users")) {
    return <Restricted scope="read:users" what="users" />;
  }
  const { q, page } = await searchParams;
  const search = q?.trim() || undefined;
  const canCreate = operator.can("create:users");
  const pools =
    canCreate && operator.can("read:connections")
      ? (await load(api.connections.list()))
          .filter((connection) => connection.strategy === "database" && connection.is_enabled)
          .map((connection) => ({ name: connection.name, displayName: connection.display_name }))
      : [];

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Users</h1>
          <p className="cl-head-desc">Everyone who can sign in through this deployment, whatever the sign-in method.</p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <CreateUserDialog pools={pools} canInvite={operator.can("create:user_tickets")} />
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by email" />
        </div>
        <Suspense key={`${search ?? ""}:${page ?? ""}`} fallback={<TableSkeleton columns={6} rows={8} />}>
          <UsersTable search={search} page={pageFrom(page)} canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function UsersTable({
  search,
  page,
  canCreate,
}: {
  search: string | undefined;
  page: number;
  canCreate: boolean;
}) {
  const { api } = await signedIn();
  const users = await load(api.users.list({ search, page, perPage: PER_PAGE }));

  return <UsersList users={users} search={search} canCreate={canCreate} />;
}
