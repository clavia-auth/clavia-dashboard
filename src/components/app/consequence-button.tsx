"use client";

import { useState } from "react";

import { Button, type ButtonVariant } from "@/components/clavia";

import { ConsequenceAction } from "./consequence-action";

type ActionProps = Omit<Parameters<typeof ConsequenceAction>[0], "open" | "onClose">;

/**
 * A button that opens its confirmation: for an action on one row of a table ("End…", "Remove…") or on a whole card
 * ("End every session…"), where no More menu holds it. The label ends with "…" since a dialog comes first;
 * `accessibleName` names the row's thing for a screen reader when the label alone would be the same on every row.
 * Small by default, as on a row or in a card; `size="md"` in a page's head.
 */
export function ConsequenceButton({
  label,
  accessibleName,
  variant = "secondary",
  size = "sm",
  ...action
}: ActionProps & { label: string; accessibleName?: string; variant?: ButtonVariant; size?: "md" | "sm" }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant={variant}
        size={size}
        aria-label={accessibleName}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <ConsequenceAction {...action} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
