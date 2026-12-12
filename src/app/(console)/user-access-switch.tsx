"use client";

import { TerminalIcon } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { CopyButton } from "@/components/app/copy-button";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { userAccessCommand } from "@/core/client-grants";
import type { UserAccess } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { setUserAccess } from "./client-grant-actions";

/**
 * Which applications may act for people on an API: every one (`all`), or only those holding a user grant (`granted`).
 * Switching to `granted` is confirmed first, naming the applications that lose access; switching back widens, and
 * takes nothing away. A system API's is chosen at the shell.
 */
export function UserAccessSwitch({
  resourceServerId,
  audience,
  access,
  losing,
  system,
  editable,
}: {
  resourceServerId: string;
  audience: string;
  access: UserAccess;
  /** The applications acting for people here that hold no user grant: what switching to `granted` would refuse. */
  losing: readonly string[];
  system: boolean;
  editable: boolean;
}) {
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state);
  const granted = access === "granted";

  if (system) {
    const command = userAccessCommand(audience, granted ? "all" : "granted");

    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          {granted
            ? "Only the applications granted below may act for operators on the server's own API."
            : "Every first-party application may act for operators on the server's own API."}{" "}
          It is chosen at the shell, never here: grant the applications that need it first, then
        </p>
        <div className="flex items-start gap-2 rounded-md bg-muted px-3 py-2">
          <TerminalIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <code className="min-w-0 flex-1 font-mono text-xs break-all">{command}</code>
          <CopyButton value={command} label="Copy the command" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor={`${id}-granted`}>Only granted applications</Label>
        <p className="text-sm text-muted-foreground">
          {granted
            ? "Only the applications granted below may ask for a token for this API on a person's behalf, each up to its grant."
            : "Every application that may name this API can act for people on it. The grants below are kept, and take effect once this is on."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        {pending ? <Spinner /> : null}
        <Switch
          id={`${id}-granted`}
          checked={granted}
          disabled={!editable || pending}
          onCheckedChange={(on) => {
            if (on) {
              setConfirming(true);
            } else {
              startTransition(async () => setState(await setUserAccess(resourceServerId, "all")));
            }
          }}
        />
      </div>
      <ConfirmAction
        open={confirming}
        onOpenChange={setConfirming}
        title="Admit only granted applications?"
        description={
          losing.length === 0 ? (
            <>Every application acting for people here holds a user grant: none loses access.</>
          ) : (
            <>
              {losing.length === 1 ? "One application holds" : `${String(losing.length)} applications hold`} no user
              grant here, and will be refused: {losing.join(", ")}. The tokens they hold on this API for people are
              revoked at once, and so are any wider than an application&apos;s grant.
            </>
          )
        }
        confirm="Admit only granted"
        destructive={losing.length > 0}
        action={() => setUserAccess(resourceServerId, "granted")}
      />
    </div>
  );
}
