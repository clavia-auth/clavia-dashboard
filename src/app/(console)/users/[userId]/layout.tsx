import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Badge, Identifier, StatusChip } from "@/components/clavia";
import { takesPassword } from "@/core/users";
import { signedIn } from "@/server/operator";

import { connectionStrategy, userById } from "./data";
import { UserActions } from "./user-actions";

export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }): Promise<Metadata> {
  const { userId } = await params;
  const { email } = await userById(userId);

  return { title: { default: email, template: `%s · ${email}` } };
}

const joined = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/**
 * A user's page: what they are (their address, their state, their second factor, their sign-in method), the actions
 * on the account in the More menu, then the tabs, Activity last.
 */
export default async function UserLayout({
  params,
  children,
}: {
  params: Promise<{ userId: string }>;
  children: React.ReactNode;
}) {
  const { operator } = await signedIn();
  if (!operator.can("read:users")) {
    return <Restricted scope="read:users" what="users" />;
  }
  const { userId } = await params;
  const user = await userById(userId);
  const password = takesPassword(user.connection, await connectionStrategy(user.connection));
  const name = user.name ?? user.email;
  const base = `/users/${user.id}`;
  const tabs = [
    { label: "Profile", href: base as Route },
    ...(operator.can("read:roles") ? [{ label: "Roles", href: `${base}/roles` as Route }] : []),
    ...(operator.can("read:organizations") ? [{ label: "Organizations", href: `${base}/organizations` as Route }] : []),
    { label: "Sessions", href: `${base}/sessions` as Route },
    { label: "Applications", href: `${base}/applications` as Route },
    {
      label: "Passkeys",
      href: `${base}/passkeys` as Route,
      count: user.passkey_count > 0 ? user.passkey_count : undefined,
    },
    { label: "Linked accounts", href: `${base}/identities` as Route },
    ...(operator.can("read:audit_events") ? [{ label: "Activity", href: `${base}/activity` as Route }] : []),
  ];

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/users">Users</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{user.email}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">User</span>
          <h1 className="cl-head-title">{name}</h1>
          <div className="cl-head-meta">
            <Identifier value={user.email} label={user.name !== null ? undefined : "Email"} />
            {user.is_active ? (
              <StatusChip state="in-place">Active</StatusChip>
            ) : (
              <StatusChip state="recommended">Deactivated</StatusChip>
            )}
            {user.mfa_enrolled ? (
              <StatusChip state="in-place">{user.passkey_count > 0 ? "Two-factor: passkey" : "Two-factor"}</StatusChip>
            ) : null}
            {!user.email_verified ? <StatusChip state="attention">Address unconfirmed</StatusChip> : null}
            <Badge mono>{user.connection}</Badge>
            <span className="cl-head-aside">Joined {joined.format(new Date(user.created_at))}</span>
          </div>
        </div>
        <div className="cl-head-actions">
          <UserActions
            userId={user.id}
            email={user.email}
            name={name}
            active={user.is_active}
            mfaEnrolled={user.mfa_enrolled}
            hasPassword={user.has_password}
            canUpdate={operator.can("update:users")}
            canSendPasswordLink={operator.can("create:user_tickets") && password}
            canDelete={operator.can("delete:users")}
            isSelf={user.id === operator.identity.subject}
          />
        </div>
      </div>
      <PageTabs items={tabs} />
      <div className="cl-flow">{children}</div>
    </>
  );
}
