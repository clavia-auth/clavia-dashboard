import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Badge, Identifier } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { holderCount, roleById } from "./data";
import { RoleActions } from "./role-actions";

export async function generateMetadata({ params }: { params: Promise<{ roleId: string }> }): Promise<Metadata> {
  const { roleId } = await params;
  const { name } = await roleById(roleId);

  return { title: { default: name, template: `%s · ${name}` } };
}

/**
 * A role's page: its name, its ID, whether a directory may grant it, what it is for; deleting it in the More menu;
 * then the tabs, Activity last.
 */
export default async function RoleLayout({
  params,
  children,
}: {
  params: Promise<{ roleId: string }>;
  children: React.ReactNode;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:roles")) {
    return <Restricted scope="read:roles" what="roles" />;
  }
  const { roleId } = await params;
  const [role, holders] = await Promise.all([roleById(roleId), holderCount(roleId)]);
  const base = `/roles/${role.id}`;
  const tabs = [
    { label: "Settings", href: base as Route },
    { label: "Permissions", href: `${base}/permissions` as Route, count: role.permissions.length },
    { label: "Holders", href: `${base}/holders` as Route, count: holders ?? undefined },
    ...(operator.can("read:audit_events") ? [{ label: "Activity", href: `${base}/activity` as Route }] : []),
  ];

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/roles">Roles</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{role.name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">Role</span>
          <h1 className="cl-head-title">{role.name}</h1>
          <div className="cl-head-meta">
            <Identifier value={role.id} label="ID" />
            {role.provisionable ? <Badge outline>Directory may grant it</Badge> : null}
          </div>
          {role.description !== "" ? <p className="cl-head-desc">{role.description}</p> : null}
        </div>
        <div className="cl-head-actions">
          <RoleActions
            roleId={role.id}
            name={role.name}
            holders={holders}
            provisionable={role.provisionable}
            canDelete={operator.can("delete:roles")}
          />
        </div>
      </div>
      <PageTabs items={tabs} />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
