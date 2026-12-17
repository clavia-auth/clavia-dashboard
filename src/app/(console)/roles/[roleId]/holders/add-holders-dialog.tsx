"use client";

import { PeoplePicker } from "../../../people-picker";
import { giveRole } from "../../actions";

/** Find people by address and give them the role, several at once. */
export function AddHoldersDialog({ roleId, roleName }: { roleId: string; roleName: string }) {
  return (
    <PeoplePicker
      opens="Add holders…"
      title={`Give ${roleName}`}
      intro="Search by email and choose one or more people. Their next token carries what it grants."
      confirmLabel="Give role"
      give={giveRole.bind(null, roleId)}
    />
  );
}
