import type { Metadata } from "next";

import { Restricted } from "@/components/app/restricted";
import { CLAVIA_ACCENT } from "@/core/branding";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { LookForm } from "../../../look-form";
import { removeOrganizationLogo, saveOrganizationLook } from "../../actions";
import { organizationById } from "../data";

export const metadata: Metadata = { title: "Branding" };

/**
 * The organization's look, worn by the pages of a request naming it, over the application's and the tenant's, value by
 * value: its colour, backgrounds and logo. Each left empty is the tenant's, which the form shows; its name is its
 * display name, above the heading.
 */
export default async function OrganizationBrandingPage({ params }: { params: Promise<{ organizationId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:branding")) {
    return <Restricted scope="read:branding" what="branding" />;
  }
  const { organizationId } = await params;
  const [organization, look, tenant] = await Promise.all([
    organizationById(organizationId),
    load(api.branding.organization(organizationId)),
    load(api.branding.get()),
  ]);
  const base = `/dashboard/organizations/${encodeURIComponent(organization.id)}/branding/logo`;

  return (
    <LookForm
      look={look}
      named={false}
      brand={look.display_name}
      description={`What the sign-in pages wear when a request names ${organization.display_name}, over the application's look and the tenant's. A value left empty is the application's where it sets one, else the tenant's. Its name, above the heading, is its display name.`}
      fallback={{
        from: "the tenant's",
        accent: tenant.accent_color ?? CLAVIA_ACCENT,
        light: tenant.page_background.light,
        dark: tenant.page_background.dark,
        logoUrl: tenant.logo_version === null ? null : `/dashboard/branding/logo?v=${tenant.logo_version}`,
      }}
      logoUrl={look.logo_version === null ? null : `${base}?v=${look.logo_version}`}
      editable={operator.can("update:branding")}
      save={saveOrganizationLook.bind(null, organization.id)}
      removeLogo={removeOrganizationLogo.bind(null, organization.id)}
    />
  );
}
