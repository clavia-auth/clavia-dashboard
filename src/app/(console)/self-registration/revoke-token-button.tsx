"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { Button } from "@/components/clavia";

import { revokeInitialAccessToken } from "./actions";
import { revokeTokenDialog } from "./words";

/**
 * Revoke one token, from its row: it cannot be undone, so its description is typed first. The row keeps the token once
 * it is no longer active, without its button, so the confirmation that revoked it can still close and say so.
 */
export function RevokeTokenButton({
  tokenId,
  description,
  uses,
  active,
}: {
  tokenId: string;
  description: string;
  uses: number;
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
        {...revokeTokenDialog({ description, uses })}
        action={revokeInitialAccessToken.bind(null, tokenId)}
      />
    </>
  );
}
