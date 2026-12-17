import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Identifier } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { organizationById } from "./data";
import { OrganizationActions } from "./organization-actions";

type Props = { params: Promise<{ organizationId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { organizationId } = await params;
  const { display_name: name } = await organizationById(organizationId);

  return { title: { default: name, template: `%s · ${name}` } };
}

/**
 * An organization's page: its display name, its id (what tokens carry) and its name (what a request names it by);
 * deleting it in the More menu; then the tabs.
 */
export default async function OrganizationLayout({ params, children }: Props) {
  const { operator } = await signedIn();
  if (!operator.can("read:organizations")) {
    return <Restricted scope="read:organizations" what="organizations" />;
  }
  const { organizationId } = await params;
  const organization = await organizationById(organizationId);
  const base = `/organizations/${organization.id}`;

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/organizations">Organizations</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{organization.display_name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Organization</span>
          <h1 className="cl-head-title">{organization.display_name}</h1>
          <div className="cl-head-meta">
            <Identifier value={organization.id} label="ID" />
            <Identifier value={organization.name} label="Name" />
          </div>
        </div>
        {operator.can("delete:organizations") ? (
          <div className="cl-head-actions">
            <OrganizationActions
              organizationId={organization.id}
              displayName={organization.display_name}
              name={organization.name}
            />
          </div>
        ) : null}
      </div>
      <PageTabs
        items={[
          { label: "Settings", href: base as Route },
          { label: "Members", href: `${base}/members` as Route },
          ...(operator.can("read:branding") ? [{ label: "Branding", href: `${base}/branding` as Route }] : []),
        ]}
      />
      <div className="cl-flow">{children}</div>
    </>
  );
}
