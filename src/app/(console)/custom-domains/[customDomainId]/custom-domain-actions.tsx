"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu } from "@/components/clavia";

import { deleteCustomDomain } from "../actions";

/**
 * What can be done to the domain as a whole: the More menu. Deleting one stops sign-in on it at once, and what was
 * issued there is used there alone; it asks for the domain to be typed.
 */
export function CustomDomainActions({
  customDomainId,
  domain,
  serving,
}: {
  customDomainId: string;
  domain: string;
  serving: boolean;
}) {
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <MoreMenu items={[{ label: "Delete custom domain…", onSelect: () => setDeleting(true), danger: true }]} />
      <ConsequenceAction
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${domain}?`}
        irreversible
        steps={[
          "Nothing is served on it from then on: its sign-in pages, its discovery and its endpoints answer 404.",
          "What was issued on it, sessions, codes and refresh tokens, was for it alone, and is no use anywhere else.",
          "Adding it again gives it a new TXT record to publish.",
        ]}
        stops={
          serving
            ? "Every application signing people in on it, until it moves to another of the tenant's hosts."
            : "Nothing: it serves nothing yet."
        }
        keeps="The tenant's own hosts and its other domains, and the audit log, which records the deletion."
        requirement="Needs delete:custom_domains: you hold it."
        confirmWord={domain}
        confirmLabel="Delete custom domain"
        action={deleteCustomDomain.bind(null, customDomainId)}
      >
        {serving
          ? "Delete a domain only once nobody signs in on it any more."
          : "It is not verified, so nobody signs in on it."}
      </ConsequenceAction>
    </>
  );
}
