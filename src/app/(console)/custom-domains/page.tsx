import type { Metadata } from "next";
import { Suspense } from "react";

import { Restricted } from "@/components/app/restricted";
import { Card, TableSkeleton } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { AddCustomDomainDialog } from "./add-custom-domain-dialog";
import { CustomDomainsList } from "./custom-domains-list";
import { renderedAt } from "./data";

export const metadata: Metadata = { title: "Custom domains" };

/**
 * The tenant's custom domains: hosts of its own its sign-in pages are served on, each proven by a `TXT` record and an
 * issuer of its own once verified. Twenty at most, all in one list.
 */
export default async function CustomDomainsPage() {
  const { operator } = await signedIn();
  if (!operator.can("read:custom_domains")) {
    return <Restricted scope="read:custom_domains" what="custom domains" />;
  }
  const canCreate = operator.can("create:custom_domains");

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Custom domains</h1>
          <p className="cl-head-desc">
            Hosts of your own the sign-in pages are served on, such as login.acme.example. Each is proven by a DNS
            record, and is an issuer of its own: what is issued on it is used there alone.
          </p>
        </div>
        {canCreate ? (
          <div className="cl-head-actions">
            <AddCustomDomainDialog />
          </div>
        ) : null}
      </div>
      <Card flush>
        <Suspense fallback={<TableSkeleton columns={4} rows={3} />}>
          <CustomDomainsTable canCreate={canCreate} />
        </Suspense>
      </Card>
    </>
  );
}

async function CustomDomainsTable({ canCreate }: { canCreate: boolean }) {
  const { api } = await signedIn();
  const domains = await load(api.customDomains.list());

  return <CustomDomainsList domains={domains} canCreate={canCreate} now={renderedAt()} />;
}
