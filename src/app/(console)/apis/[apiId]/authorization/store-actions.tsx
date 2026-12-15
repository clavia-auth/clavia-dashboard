"use client";

import { ConsequenceButton } from "@/components/app/consequence-button";

import { deleteAuthorizationStore, turnOffAuthorization } from "./actions";
import { deleteStoreDialog, switchOffDialog } from "./words";

/**
 * Switching authorization off keeps the store and refuses every decision; deleting the store cannot be undone, and asks
 * for the API's name before the API's `confirm=delete` is sent. Both say so first.
 */
export function StoreActions({ apiId, name, enabled }: { apiId: string; name: string; enabled: boolean }) {
  return (
    <>
      {enabled ? (
        <ConsequenceButton
          label="Switch off…"
          size="md"
          {...switchOffDialog(name)}
          action={() => turnOffAuthorization(apiId)}
        />
      ) : null}
      <ConsequenceButton
        label="Delete the store…"
        size="md"
        variant="danger-outline"
        {...deleteStoreDialog(name)}
        action={() => deleteAuthorizationStore(apiId)}
      />
    </>
  );
}
