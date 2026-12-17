import type { Route } from "next";

import { PageTabs } from "@/components/app/page-tabs";
import { Restricted } from "@/components/app/restricted";
import { signedIn } from "@/server/operator";

/**
 * The tenant's look on its sign-in pages (Clavia 0.20): what it wears (its name, colours, backgrounds, logo), and a
 * stylesheet of its own, each on a tab. An application's look and an organization's are set on their own pages, and
 * win over the tenant's value by value.
 */
export default async function BrandingLayout({ children }: { children: React.ReactNode }) {
  const { operator } = await signedIn();
  if (!operator.can("read:branding")) {
    return <Restricted scope="read:branding" what="branding" />;
  }

  return (
    <>
      <div className="cl-head">
        <div className="cl-head-text">
          <h1 className="cl-head-title">Branding</h1>
          <p className="cl-head-desc">
            How your sign-in pages look. Each value falls back to Clavia&apos;s; an application&apos;s or an
            organization&apos;s own look wins over yours where it sets one.
          </p>
        </div>
      </div>
      <PageTabs
        items={[
          { label: "Look", href: "/branding" as Route },
          { label: "Stylesheet", href: "/branding/stylesheet" as Route },
        ]}
      />
      <div className="cl-flow">{children}</div>
    </>
  );
}
