"use client";

import { useState, useTransition } from "react";

import { ConsequenceDialog } from "@/components/clavia";
import { IDLE, type ActionState } from "@/server/action-state";

import { useActionFeedback } from "./use-action-feedback";

/** What a ConsequenceDialog says, without what opens it and what it runs: what a page's words module builds. */
export type ConsequenceDialogContent = Omit<
  Parameters<typeof ConsequenceDialog>[0],
  "open" | "pending" | "onConfirm" | "onCancel"
>;

/**
 * A ConsequenceDialog that runs a server action: it stays open, Cancel disabled, until the action answers; the
 * outcome is toasted, and a success closes it. The caller opens it (from a MoreMenu item) and says when it closed.
 */
export function ConsequenceAction({
  open,
  onClose,
  action,
  ...dialog
}: ConsequenceDialogContent & { open: boolean; onClose: () => void; action: () => Promise<ActionState> }) {
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, onClose);

  return (
    <ConsequenceDialog
      {...dialog}
      open={open}
      pending={pending}
      onCancel={onClose}
      onConfirm={() => startTransition(async () => setState(await action()))}
    />
  );
}
