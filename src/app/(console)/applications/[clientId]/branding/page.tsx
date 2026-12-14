import type { Metadata } from "next";

import { Notice } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { applicationById } from "../data";
import { BrandingForm } from "./branding-form";

export const metadata: Metadata = { title: "Branding" };

/**
 * The application's look on the sign-in pages of its authorization requests (Clavia #25): its colour and its logo,
 * beside its name. An application that registered itself with nobody checking it wears none of it: Clavia prints
 * nothing of an unvetted application on its pages.
 */
export default async function ApplicationBrandingPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);
  const base = `/dashboard/applications/${encodeURIComponent(client.client_id)}/branding/logo`;

  return (
    <>
      {client.registration?.access === "open" ? (
        <Notice tone="attention" title="Clavia shows none of it">
          This application registered itself, and nobody checked it: its sign-in pages wear Clavia&apos;s look and never
          print its name, its logo or its colour, whatever is set here.
        </Notice>
      ) : null}
      <BrandingForm
        key={`${client.accent_color ?? ""}:${client.logo_version ?? ""}`}
        clientId={client.client_id}
        name={client.name}
        accentColor={client.accent_color}
        logoUrl={client.logo_version === null ? null : `${base}?v=${client.logo_version}`}
        editable={operator.can("update:clients")}
      />
    </>
  );
}
