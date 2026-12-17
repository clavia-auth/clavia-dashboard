import type { Metadata } from "next";

import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { LookForm } from "./look-form";

export const metadata: Metadata = { title: "Branding" };

/** The tenant's look: its name, its colour, a page background per colour scheme and its logo, beside two previews. */
export default async function BrandingPage() {
  const { operator, api } = await signedIn();
  const look = await load(api.branding.get());

  // Not keyed on what is saved: the refresh after a save would remount the form with it, in the same render as the
  // action's outcome, which would then never be announced.
  return (
    <LookForm
      look={look}
      logoUrl={look.logo_version === null ? null : `/dashboard/branding/logo?v=${look.logo_version}`}
      editable={operator.can("update:branding")}
    />
  );
}
