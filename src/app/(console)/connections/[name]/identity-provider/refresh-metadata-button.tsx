"use client";

import { RefreshCw } from "lucide-react";
import { useActionState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/clavia";
import { IDLE } from "@/server/action-state";

import { refreshSamlMetadata } from "../../actions";

/** Read the identity provider's metadata again, after it rolled a certificate over; the outcome is toasted. */
export function RefreshMetadataButton({ name }: { name: string }) {
  const [state, action, pending] = useActionState(refreshSamlMetadata.bind(null, name), IDLE);
  useActionFeedback(state);

  return (
    <form action={action}>
      <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
        <RefreshCw size={14} aria-hidden="true" />
        Refresh metadata
      </Button>
    </form>
  );
}
