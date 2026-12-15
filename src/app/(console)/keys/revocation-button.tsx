"use client";

import { useState, useTransition } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { Button, type ButtonVariant } from "@/components/clavia";
import type { SigningKey } from "@/core/management/schemas";
import type { ActionState } from "@/server/action-state";

import { revocationCount } from "./actions";
import { revokeDialog, type RevocationCount, rotateAndRevokeDialog } from "./words";

type Key = Pick<SigningKey, "kid" | "created_at">;

/** Which revocation the button confirms: a retired key's, or the active key's with a rotation. */
export type Revocation =
  | Readonly<{ kind: "revoke"; key: Pick<SigningKey, "kid" | "retired_at"> }>
  | Readonly<{ kind: "rotate-and-revoke"; active: Key; next: Key | null }>;

/**
 * A button opening a revocation's confirmation, which says how many live access tokens it revokes: Clavia counts them
 * when the dialog opens (`revocationCount`), never with the list, so the dialog says "counting" until it answers, and
 * goes on without a number if it does not. Rotating and revoking counts the active key's: the next key signed nothing.
 */
export function RevocationButton({
  label,
  accessibleName,
  variant = "danger-outline",
  size = "sm",
  revocation,
  action,
}: {
  label: string;
  accessibleName?: string;
  variant?: ButtonVariant;
  size?: "md" | "sm";
  revocation: Revocation;
  action: () => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<RevocationCount>({ status: "counting" });
  const [, startCounting] = useTransition();
  const kid = revocation.kind === "revoke" ? revocation.key.kid : revocation.active.kid;
  const content =
    revocation.kind === "revoke"
      ? revokeDialog(revocation.key, count)
      : rotateAndRevokeDialog({ active: revocation.active, next: revocation.next, count });

  return (
    <>
      <Button
        variant={variant}
        size={size}
        aria-label={accessibleName}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          setCount({ status: "counting" });
          startCounting(async () => setCount(await revocationCount(kid)));
        }}
      >
        {label}
      </Button>
      <ConsequenceAction {...content} open={open} onClose={() => setOpen(false)} action={action} />
    </>
  );
}
