"use client";

import { useState } from "react";

import { type ActionState, wasReloaded } from "@/server/action-state";

/** What the hook keeps across renders: the copy the draft started from, the draft, and the last outcome read. */
type Kept<D> = Readonly<{
  base: D;
  signature: string;
  draft: D;
  outcome: number | null;
  /** The last outcome was a change refused because the record changed meanwhile: the next copy keeps the edits. */
  keep: boolean;
  /** The last outcome was a save that went through: the draft starts again from the copy, changed or not. */
  restart: boolean;
}>;

export type KeptDraft<D> = Readonly<{
  /** The form as the operator edits it. */
  draft: D;
  /** Change the draft: a value, or a change of the current one. */
  setDraft: (update: D | ((current: D) => D)) => void;
  /** Start the draft again from Clavia's copy. */
  discard: () => void;
}>;

/**
 * A form's draft of what Clavia holds (`copy`, the record as the form reads it), started again from the copy whenever
 * it changes, without remounting the form (see `useStartOver`), except after a change refused because the record
 * changed meanwhile (issue 256): `perform()` then re-reads the page and answers `reloaded`, and the new copy takes the
 * operator's edits on top (`keep`, usually `keepEdits`), so they review them against what is there now and save again.
 *
 * Whether the refusal or the re-read page reaches the form first is React's and Next's to decide, so neither is
 * assumed: while a save is `pending`, a new copy waits for its outcome; a refusal read before the copy marks the next
 * copy as one to keep the edits over.
 *
 * A save that went through starts the draft again from the copy even when the copy reads the same: a field Clavia
 * never gives back (an OpenID provider's client secret, keys pasted to replace a set) would otherwise keep what was
 * typed, shown and in memory after it was saved, and be sent again with the next save. Only a refusal as changed
 * meanwhile keeps what the operator typed, secrets included, since nothing of it was saved; discarding drops it.
 */
export function useKeptDraft<D>(
  copy: D,
  state: ActionState,
  pending: boolean,
  keep: (base: D, mine: D, theirs: D) => D,
): KeptDraft<D> {
  const signature = JSON.stringify(copy);
  const [kept, setKept] = useState<Kept<D>>(() => ({
    base: copy,
    signature,
    draft: copy,
    outcome: null,
    keep: false,
    restart: false,
  }));

  // React's "adjusting some state when a prop changes": worked out in the render that sees the change.
  let next = kept;
  if (state.status !== "idle" && state.at !== next.outcome) {
    const reloaded = wasReloaded(state);
    const saved = state.status === "success";
    next = {
      ...next,
      outcome: state.at,
      keep: reloaded || (state.status === "error" && next.keep),
      restart: saved || (!reloaded && next.restart),
    };
  }
  if ((signature !== next.signature || next.restart) && !pending) {
    const draft = next.keep && signature !== next.signature ? keep(next.base, next.draft, copy) : copy;
    next = { base: copy, signature, draft, outcome: next.outcome, keep: false, restart: false };
  }
  if (next !== kept) {
    setKept(next);
  }

  return {
    draft: next.draft,
    setDraft: (update) =>
      setKept((current) => ({
        ...current,
        draft: typeof update === "function" ? (update as (current: D) => D)(current.draft) : update,
      })),
    discard: () => setKept((current) => ({ ...current, draft: current.base, keep: false, restart: false })),
  };
}
