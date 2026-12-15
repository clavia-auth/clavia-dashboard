import { Notice } from "@/components/clavia";
import { CHANGED_MEANWHILE_TITLE } from "@/core/changed-meanwhile";
import type { ActionState } from "@/server/action-state";

/**
 * Said above a form whose change Clavia refused because the record changed meanwhile (issue 256): the page shows the
 * record as it is now, with the operator's changes kept on top, until they save again or discard them.
 */
export function ChangedMeanwhileNotice({ state }: { state: ActionState }) {
  if (state.status !== "error" || state.reloaded !== true) {
    return null;
  }

  return (
    <Notice tone="attention" title={CHANGED_MEANWHILE_TITLE}>
      {state.message}
    </Notice>
  );
}
