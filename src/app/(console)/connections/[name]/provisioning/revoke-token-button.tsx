"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { Button } from "@/components/clavia";

import { revokeProvisioningToken } from "../../actions";

/**
 * Revoke one token, from its row: it cannot be undone, so its description is typed first. The directory holding it is
 * refused at once; the accounts it provisioned stay. The row keeps it once the token is no longer `active`, without
 * its button, so the confirmation that revoked it can still close and say so.
 */
export function RevokeTokenButton({
  tokenId,
  description,
  active,
}: {
  tokenId: string;
  description: string;
  active: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {active ? (
        <Button size="sm" aria-label={`Revoke ${description}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Revoke…
        </Button>
      ) : null}
      <ConsequenceAction
        open={open}
        onClose={() => setOpen(false)}
        title={`Revoke “${description}”?`}
        irreversible
        stops="Provisioning with this token, at once: the directory holding it creates, changes and removes nobody more."
        keeps="The accounts it provisioned, and the other tokens."
        requirement="Needs delete:provisioning_tokens: you hold it."
        confirmWord={description}
        confirmLabel="Revoke token"
        action={revokeProvisioningToken.bind(null, tokenId)}
      >
        To replace it without a gap, issue the next token and give it to the directory first.
      </ConsequenceAction>
    </>
  );
}
