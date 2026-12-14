import type { Metadata } from "next";
import Link from "next/link";

import { Button, Card, EmptyState } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { CreateApplicationForm } from "./create-application-form";

export const metadata: Metadata = { title: "Create an application" };

/**
 * Creating an application, a page of its own: what kind it is first, which sets how it signs in and what it may ask
 * for, then its details. A confidential application's secret is shown once, over this page, then its page opens.
 */
export default async function CreateApplicationPage() {
  const { operator } = await signedIn();
  if (!operator.can("create:clients")) {
    return (
      <Card>
        <EmptyState
          title="You can't create applications"
          action={<Button href="/applications">Back to the applications</Button>}
        >
          Your roles on the Management API do not grant <code className="cl-word">create:clients</code>. Ask an
          administrator for a role that does, then sign in again.
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      <nav className="cl-crumbs" aria-label="Breadcrumb">
        <Link href="/applications">Applications</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Create</span>
      </nav>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Create an application</h1>
          <p className="cl-head-desc">
            Say what it is. Its settings start from what that kind of application needs; its grants and addresses can be
            changed afterwards, whether it keeps a secret and whether it is yours cannot.
          </p>
        </div>
      </div>
      <CreateApplicationForm />
    </>
  );
}
