"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu } from "@/components/clavia";

import { deleteTenant } from "../actions";

/**
 * What can be done to the tenant as a whole: the More menu, for a tenant other than the system one. Deleting it takes
 * everything of it and cannot be undone, so it asks for its slug, which no other tenant has, to be typed.
 */
export function TenantActions({ tenantId, name, slug }: { tenantId: string; name: string; slug: string }) {
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <MoreMenu items={[{ label: "Delete tenant…", onSelect: () => setDeleting(true), danger: true }]} />
      <ConsequenceAction
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${name}?`}
        irreversible
        steps={[
          "Its accounts, applications, APIs, roles, sign-in methods, keys and audit log are deleted, in one go.",
          "Every token it issued is unknown from then on, and its hosts answer 404.",
          "Its authorization stores are deleted after.",
        ]}
        stops="Everything about it: every sign-in, every application and API relying on it."
        keeps="The other tenants, and this instance's audit log, which records the deletion."
        requirement="Needs delete:tenants: you hold it."
        confirmWord={slug}
        confirmLabel="Delete tenant"
        action={deleteTenant.bind(null, tenantId)}
      >
        Delete a tenant only when nobody will sign in to it again. Nothing of it can be brought back.
      </ConsequenceAction>
    </>
  );
}
