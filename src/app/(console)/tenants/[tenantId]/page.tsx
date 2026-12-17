import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { RelativeTime } from "@/components/app/relative-time";
import { Restricted } from "@/components/app/restricted";
import { Badge, Button, Card, Identifier, TableSkeleton } from "@/components/clavia";
import { tenantAccess } from "@/core/tenants";
import { signedIn } from "@/server/operator";

import { tenantById } from "./data";
import { RenameTenantForm } from "./rename-tenant-form";
import { TenantActions } from "./tenant-actions";
import { TenantKeysCard } from "./tenant-keys-card";

export async function generateMetadata({ params }: { params: Promise<{ tenantId: string }> }): Promise<Metadata> {
  const { tenantId } = await params;
  const { name } = await tenantById(tenantId);

  return { title: name };
}

/**
 * A tenant's page: its slug, issuer and hosts, which never change, and where it is administered; its name, which may;
 * deleting it in the More menu, never offered for the system tenant, which Clavia refuses to delete.
 */
export default async function TenantPage({ params }: { params: Promise<{ tenantId: string }> }) {
  const { operator } = await signedIn();
  if (!operator.can("read:tenants")) {
    return <Restricted scope="read:tenants" what="tenants" />;
  }
  const { tenantId } = await params;
  const tenant = await tenantById(tenantId);
  const access = tenantAccess(tenant);

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/tenants">Tenants</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{tenant.name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Tenant</span>
          <h1 className="cl-head-title">{tenant.name}</h1>
          <div className="cl-head-meta">
            <Identifier value={tenant.id} label="ID" />
            {tenant.slug !== null ? <Identifier value={tenant.slug} label="Slug" /> : null}
            {tenant.system ? <Badge outline>System</Badge> : null}
          </div>
          <p className="cl-head-desc">
            {tenant.system
              ? "The instance's own tenant, which this dashboard administers. It has no slug, and is never deleted."
              : "An identity provider of its own. Its accounts, applications and keys are administered through its own Management API, never from here."}
          </p>
        </div>
        {!tenant.system && operator.can("delete:tenants") ? (
          <div className="cl-head-actions">
            <TenantActions tenantId={tenant.id} name={tenant.name} slug={tenant.slug ?? tenant.id} />
          </div>
        ) : null}
      </div>
      <div className="cl-flow">
        <RenameTenantForm tenantId={tenant.id} name={tenant.name} editable={operator.can("update:tenants")} />
        <Card
          title="Where it is"
          description="Made of its slug, so they never change. Each host needs a DNS record and a certificate."
          actions={
            operator.can("read:audit_events") ? (
              <Button
                variant="quiet"
                size="sm"
                href={`/audit?target_type=tenant&target_id=${encodeURIComponent(tenant.id)}` as Route}
              >
                Open in the audit log
              </Button>
            ) : undefined
          }
        >
          <dl className="cl-facts">
            <dt>Issuer</dt>
            <dd>
              <Identifier value={tenant.issuer} name="the issuer" />
            </dd>
            <dt>Sign-in host</dt>
            <dd>
              <Identifier value={tenant.hosts.auth} name="the sign-in host" />
            </dd>
            <dt>Management host</dt>
            <dd>
              <Identifier value={tenant.hosts.management} name="the management host" />
            </dd>
            <dt>Management API</dt>
            <dd>
              <Identifier value={access.audience} name="the Management API's address" />
            </dd>
            <dt>Created</dt>
            <dd>
              <RelativeTime value={tenant.created_at} />
            </dd>
          </dl>
        </Card>
        {!tenant.system ? (
          <Suspense fallback={<TableSkeleton columns={4} rows={3} />}>
            <TenantKeysCard tenantId={tenant.id} name={tenant.name} />
          </Suspense>
        ) : null}
      </div>
    </>
  );
}
