"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";

import { deleteRole } from "../actions";
import { holdersPhrase } from "../words";

/**
 * What can be done to the role as a whole: the More menu. Deleting it cannot be undone, so it asks for the role's
 * name to be typed, and says what its holders lose and what they keep.
 */
export function RoleActions({
  roleId,
  name,
  holders,
  provisionable,
  canDelete,
}: {
  roleId: string;
  name: string;
  holders: number | null;
  provisionable: boolean;
  canDelete: boolean;
}) {
  const [deleting, setDeleting] = useState(false);
  const items: MoreMenuItem[] = canDelete
    ? [{ label: "Delete role…", onSelect: () => setDeleting(true), danger: true }]
    : [];
  const who = holders === null ? "everyone who holds it" : `its ${holdersPhrase(holders)}`;

  return (
    <>
      <MoreMenu items={items} />
      <ConsequenceAction
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${name}?`}
        irreversible
        steps={[
          holders === 0 ? "Nobody holds it: no token changes." : `It is taken from ${who}.`,
          ...(provisionable ? [`A directory group named “${name}” gives nothing any more.`] : []),
          "The role and the permissions it grants are deleted.",
        ]}
        stops={
          holders === 0
            ? "Nothing: nobody holds it."
            : `The permissions it grants, for ${who}, from their next token, unless another of their roles grants them.`
        }
        keeps="The people, their other roles, and tokens issued before, until they expire. The audit log's entries about it."
        requirement="Needs delete:roles: you hold it."
        confirmWord={name}
        confirmLabel="Delete role"
        action={deleteRole.bind(null, roleId)}
      >
        Delete a role only when nobody should hold it again. To change what it grants, change its permissions instead.
      </ConsequenceAction>
    </>
  );
}
