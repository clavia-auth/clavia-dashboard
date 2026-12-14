import { Plus } from "lucide-react";
import type { Metadata } from "next";
import { Fragment, Suspense } from "react";

import { pageFrom } from "@/components/app/pager";
import { Restricted } from "@/components/app/restricted";
import { TableSkeleton } from "@/components/app/table-skeleton";
import { Button, Card, SearchField } from "@/components/clavia";
import type { ClientRegistrationAccess } from "@/core/management/schemas";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { FactMark } from "./application-badges";
import { ApplicationsList } from "./applications-list";
import { FACT_MEANINGS, FACTS } from "./facts";
import { registrationFrom } from "./registration";
import { RegistrationFilter } from "./registration-filter";

export const metadata: Metadata = { title: "Applications" };

const PER_PAGE = 25;

/**
 * Every application, newest first, a page at a time. Clavia's list searches the name and the client ID and filters
 * by how an application registered itself, and by nothing else: the page offers what the API does, never a filter of
 * one page in the browser (so no filter by kind).
 */
export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; registration?: string }>;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:clients")) {
    return <Restricted scope="read:clients" what="applications" />;
  }
  const { q, page, registration: asked } = await searchParams;
  const search = q?.trim() || undefined;
  const registration = registrationFrom(asked);
  const canCreate = operator.can("create:clients");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Applications</h1>
          <p className="cl-head-desc">
            Everything that asks Clavia for tokens: web apps, single-page and mobile apps, services and devices.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <Button variant="primary" href="/applications/new">
              <Plus size={15} aria-hidden="true" />
              Create application
            </Button>
          </div>
        ) : null}
      </div>
      <Card flush>
        <div className="cl-toolbar">
          <SearchField label="Search by name or client ID" />
          <RegistrationFilter />
        </div>
        <Suspense
          key={`${search ?? ""}:${page ?? ""}:${registration ?? ""}`}
          fallback={<TableSkeleton columns={5} rows={8} />}
        >
          <ApplicationsTable search={search} page={pageFrom(page)} registration={registration} canCreate={canCreate} />
        </Suspense>
      </Card>
      <Card title="What the facts mean">
        <dl className="cl-facts cl-legend">
          {FACTS.map((fact) => (
            <Fragment key={fact}>
              <dt>
                <FactMark fact={fact} />
              </dt>
              <dd>{FACT_MEANINGS[fact]}</dd>
            </Fragment>
          ))}
        </dl>
      </Card>
    </>
  );
}

async function ApplicationsTable({
  search,
  page,
  registration,
  canCreate,
}: {
  search: string | undefined;
  page: number;
  registration: ClientRegistrationAccess | undefined;
  canCreate: boolean;
}) {
  const { api } = await signedIn();
  const clients = await load(api.clients.list({ search, page, perPage: PER_PAGE, registration }));

  return <ApplicationsList clients={clients} search={search} registration={registration} canCreate={canCreate} />;
}
