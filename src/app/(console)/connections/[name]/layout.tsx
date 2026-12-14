import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Badge, Identifier, StatusChip } from "@/components/clavia";
import { isBuiltIn, isProvisionable, KIND_LABELS, METHOD_STATE_LABELS, methodState } from "@/core/connections";
import { signedIn } from "@/server/operator";

import { METHOD_STATE_CHIPS } from "../connections-list";
import { applicationsOf, connectionByName } from "./data";
import { MethodActions } from "./method-actions";

export async function generateMetadata({ params }: { params: Promise<{ name: string }> }): Promise<Metadata> {
  const { name } = await params;
  const { display_name } = await connectionByName(name);

  return { title: { default: display_name, template: `%s · ${display_name}` } };
}

/**
 * A sign-in method's page: what it is (its kind, its name, its state, whether it is a domain one or built in), what
 * can be done to it as a whole in the More menu, then its tabs, Activity last.
 */
export default async function ConnectionLayout({
  params,
  children,
}: {
  params: Promise<{ name: string }>;
  children: React.ReactNode;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:connections")) {
    return <Restricted scope="read:connections" what="sign-in methods" />;
  }
  const { name } = await params;
  const connection = await connectionByName(name);
  const applications = await applicationsOf(connection.name);
  const state = methodState(connection);
  const builtIn = isBuiltIn(connection);
  const base = `/connections/${encodeURIComponent(connection.name)}`;
  const tabs = [
    { label: "Settings", href: base as Route },
    ...(connection.saml !== null ? [{ label: "Identity provider", href: `${base}/identity-provider` as Route }] : []),
    ...(isProvisionable(connection.strategy) ? [{ label: "Provisioning", href: `${base}/provisioning` as Route }] : []),
    ...(operator.can("read:audit_events") ? [{ label: "Activity", href: `${base}/activity` as Route }] : []),
  ];

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/connections">Sign-in methods</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{connection.display_name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Sign-in method · {KIND_LABELS[connection.strategy]}</span>
          <h1 className="cl-head-title">{connection.display_name}</h1>
          <div className="cl-head-meta">
            <Identifier value={connection.name} />
            <StatusChip state={METHOD_STATE_CHIPS[state]}>{METHOD_STATE_LABELS[state]}</StatusChip>
            {connection.is_domain_connection ? <Badge outline>Domain</Badge> : null}
            {builtIn ? <Badge outline>Built in</Badge> : null}
          </div>
        </div>
        <div className="cl-head-actions">
          <MethodActions
            name={connection.name}
            displayName={connection.display_name}
            enabled={connection.is_enabled}
            domain={connection.is_domain_connection}
            applications={applications?.items.map((application) => application.name) ?? null}
            refreshable={connection.saml?.metadata_url !== null && connection.saml?.metadata_url !== undefined}
            canUpdate={operator.can("update:connections")}
            canDelete={operator.can("delete:connections") && !builtIn}
          />
        </div>
      </div>
      <PageTabs items={tabs} />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
