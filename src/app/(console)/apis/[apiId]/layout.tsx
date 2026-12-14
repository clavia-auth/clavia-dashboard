import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Badge, Identifier, StatusChip } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { ApiActions } from "./api-actions";
import { apiById, grantCounts } from "./data";

type Props = { params: Promise<{ apiId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { apiId } = await params;
  const { name } = await apiById(apiId);

  return { title: { default: name, template: `%s · ${name}` } };
}

/**
 * An API's page: its name, its audience, whether it enforces roles, its token format and whom it admits to act for
 * people; deleting it in the More menu (never a system API); then the tabs, Activity last.
 */
export default async function ApiLayout({ params, children }: Props) {
  const { operator } = await signedIn();
  if (!operator.can("read:resource_servers")) {
    return <Restricted scope="read:resource_servers" what="APIs" />;
  }
  const { apiId } = await params;
  const [resourceServer, grants] = await Promise.all([apiById(apiId), grantCounts(apiId)]);
  const base = `/apis/${resourceServer.id}`;
  const system = resourceServer.is_system;
  const tabs = [
    { label: "Settings", href: base as Route },
    { label: "Permissions", href: `${base}/permissions` as Route, count: resourceServer.permissions.length },
    ...(operator.can("read:client_grants")
      ? [
          { label: "Machine access", href: `${base}/applications` as Route, count: grants.client ?? undefined },
          { label: "Access for people", href: `${base}/user-access` as Route, count: grants.user ?? undefined },
        ]
      : []),
    // A system API's tokens are read by the server alone: no claims to add, and no fine-grained authorization.
    ...(system
      ? []
      : [
          { label: "Claims", href: `${base}/claims` as Route, count: resourceServer.claims.length },
          { label: "Authorization", href: `${base}/authorization` as Route },
        ]),
    ...(operator.can("read:audit_events") ? [{ label: "Activity", href: `${base}/activity` as Route }] : []),
  ];

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/apis">APIs</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{resourceServer.name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">{system ? "API · The server's own" : "API"}</span>
          <h1 className="cl-head-title">{resourceServer.name}</h1>
          <div className="cl-head-meta">
            <Identifier value={resourceServer.identifier} label="Audience" />
            {resourceServer.enforce_policies ? <StatusChip state="in-place">Roles enforced</StatusChip> : null}
            <Badge>{resourceServer.access_token_format === "jwt" ? "JWT access tokens" : "Opaque access tokens"}</Badge>
            {resourceServer.user_access === "granted" ? <Badge>Only granted applications</Badge> : null}
            {system ? <Badge outline>System</Badge> : null}
          </div>
        </div>
        <div className="cl-head-actions">
          <ApiActions
            apiId={resourceServer.id}
            name={resourceServer.name}
            canDelete={operator.can("delete:resource_servers") && !system}
          />
        </div>
      </div>
      <PageTabs items={tabs} />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
