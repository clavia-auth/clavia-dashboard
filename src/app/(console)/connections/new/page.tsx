import type { Metadata } from "next";
import Link from "next/link";

import { Restricted } from "@/components/app/restricted";
import { signedIn } from "@/server/operator";

import { type Creatable, CreateMethodForm } from "./create-method-form";

export const metadata: Metadata = { title: "Add a sign-in method" };

/**
 * A new sign-in method: a pool of password accounts, an OpenID Connect provider found from its issuer, or a SAML
 * identity provider read from its metadata. The kind first, then its fields; on success, the method's page.
 * `?kind=saml` opens it with that kind chosen.
 */
export default async function NewConnectionPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { operator } = await signedIn();
  if (!operator.can("create:connections")) {
    return <Restricted scope="create:connections" what="this page" />;
  }

  const { kind } = await searchParams;
  const initial: Creatable = kind === "oidc" || kind === "saml" ? kind : "database";

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/connections">Sign-in methods</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Add</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Add a sign-in method</h1>
          <p className="cl-head-desc">
            Pick what people sign in with. Google, GitHub and email codes are built in: switch them on from their page
            in the list.
          </p>
        </div>
      </div>
      <CreateMethodForm initialKind={initial} />
    </>
  );
}
