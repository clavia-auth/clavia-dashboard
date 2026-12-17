"use client";

import { useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button } from "@/components/clavia";
import { type ActionState, IDLE } from "@/server/action-state";

import { verifyCustomDomain } from "../actions";

/** Ask Clavia to look for the domain's TXT record now: at once, since a record not found changes nothing. */
export function VerifyButton({ customDomainId }: { customDomainId: string }) {
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state);

  return (
    <Button
      variant="primary"
      disabled={pending}
      aria-busy={pending}
      onClick={() => startTransition(async () => setState(await verifyCustomDomain(customDomainId)))}
    >
      Verify
    </Button>
  );
}
