import type { Metadata, Route } from "next";
import Link from "next/link";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { Button, Identifier, StatusChip } from "@/components/clavia";
import { actsForPeople, usesClientCredentials } from "@/core/client-grants";
import { signedIn } from "@/server/operator";

import { ApplicationBadges } from "../application-badges";
import { KINDS, kindOf } from "../kinds";
import { ApplicationActions } from "./application-actions";
import { applicationById } from "./data";

type Props = { params: Promise<{ clientId: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { clientId } = await params;
  const { name } = await applicationById(clientId);

  return { title: { default: name, template: `%s · ${name}` } };
}

/**
 * An application's page: what it is (its kind, its client ID, its facts, PKCE and DPoP when it must use them), Try a
 * sign-in when it signs people in, the actions on it in the More menu, then the tabs, Activity last.
 */
export default async function ApplicationLayout({ params, children }: Props) {
  const { operator } = await signedIn();
  if (!operator.can("read:clients")) {
    return <Restricted scope="read:clients" what="applications" />;
  }
  const { clientId } = await params;
  const client = await applicationById(clientId);
  const kind = kindOf(client);
  const base = `/applications/${encodeURIComponent(client.client_id)}`;
  const signsPeopleIn = client.grant_types.includes("authorization_code");
  const tabs = [
    { label: "Settings", href: base as Route },
    ...(client.grant_types.includes("authorization_code")
      ? [{ label: "Sign-in methods", href: `${base}/connections` as Route }]
      : []),
    // A third-party application is shown what it is given, and no consent screen names a claim.
    // What an application may ask each API for, as itself (client credentials) or for people (code, device).
    ...((usesClientCredentials(client) || actsForPeople(client)) && operator.can("read:client_grants")
      ? [{ label: "APIs", href: `${base}/apis` as Route }]
      : []),
    ...(client.is_first_party
      ? [{ label: "Claims", href: `${base}/claims` as Route, count: client.claims.length }]
      : []),
    // Branding shows on the sign-in pages of its authorization requests (Clavia #25).
    ...(client.grant_types.includes("authorization_code")
      ? [{ label: "Branding", href: `${base}/branding` as Route }]
      : []),
    ...(client.grant_types.includes("authorization_code")
      ? [
          client.jwks === null
            ? { label: "Signed requests", href: `${base}/signed-requests` as Route }
            : { label: "Signed requests", href: `${base}/signed-requests` as Route, count: client.jwks.keys.length },
        ]
      : []),
    ...(operator.can("read:audit_events") ? [{ label: "Activity", href: `${base}/activity` as Route }] : []),
  ];

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/applications">Applications</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{client.name}</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <span className="cl-head-kind">{kind !== null ? `Application · ${KINDS[kind].label}` : "Application"}</span>
          <h1 className="cl-head-title">{client.name}</h1>
          <div className="cl-head-meta">
            <Identifier value={client.client_id} label="Client ID" />
            <ApplicationBadges client={client} />
            {signsPeopleIn && client.require_pkce ? <StatusChip state="in-place">PKCE required</StatusChip> : null}
            {client.dpop_bound_access_tokens ? <StatusChip state="in-place">DPoP required</StatusChip> : null}
          </div>
        </div>
        <div className="cl-head-actions">
          {signsPeopleIn && client.redirect_uris.length > 0 ? (
            <Button href={`/tools/authorization-request?client=${encodeURIComponent(client.client_id)}` as Route}>
              Try a sign-in
            </Button>
          ) : null}
          <ApplicationActions
            clientId={client.client_id}
            name={client.name}
            confidential={client.client_type === "confidential"}
            canUpdate={operator.can("update:clients")}
            canDelete={operator.can("delete:clients")}
          />
        </div>
      </div>
      <PageTabs items={tabs} />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
