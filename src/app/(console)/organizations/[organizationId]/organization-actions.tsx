"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu } from "@/components/clavia";

import { deleteOrganization } from "../actions";

/**
 * What can be done to the organization as a whole: the More menu. Deleting it takes its memberships and the roles given
 * within it, and the tokens naming it; it asks for its name to be typed.
 */
export function OrganizationActions({
  organizationId,
  displayName,
  name,
}: {
  organizationId: string;
  displayName: string;
  name: string;
}) {
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <MoreMenu items={[{ label: "Delete organization…", onSelect: () => setDeleting(true), danger: true }]} />
      <ConsequenceAction
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${displayName}?`}
        irreversible
        steps={[
          "Every membership of it goes, and the roles given within it.",
          "The codes, refresh tokens and access tokens naming it are deleted with it: they stop working.",
          "A request naming it is refused from then on.",
        ]}
        stops="Signing in for it, in every application that names it."
        keeps="Its people, as accounts of the tenant, with their own roles; and the audit log, which records the deletion."
        requirement="Needs delete:organizations: you hold it."
        confirmWord={name}
        confirmLabel="Delete organization"
        action={deleteOrganization.bind(null, organizationId)}
      >
        Delete an organization only when nobody signs in for it any more.
      </ConsequenceAction>
    </>
  );
}
