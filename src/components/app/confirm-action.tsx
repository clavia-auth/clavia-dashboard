"use client";

import { useId, useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import type { ActionState } from "@/server/action-state";

import { useActionFeedback } from "./use-action-feedback";

/**
 * An action that asks first: a dialog saying what will happen, then the server action,
 * its outcome toasted. Either `trigger` opens it (a button), or the caller controls it
 * with `open` — what a menu item does, since the menu unmounts as it closes.
 *
 * `typeToConfirm` asks for a word to be typed before the action can be taken, for one that
 * breaks things for others at once and cannot be undone (revoking a signing key).
 */
export function ConfirmAction({
  trigger,
  open: controlled,
  onOpenChange,
  title,
  description,
  confirm,
  destructive = false,
  typeToConfirm,
  action,
}: {
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: string;
  description: React.ReactNode;
  confirm: string;
  destructive?: boolean;
  typeToConfirm?: string;
  action: () => Promise<ActionState>;
}) {
  const [uncontrolled, setUncontrolled] = useState(false);
  const open = controlled ?? uncontrolled;
  const [typed, setTyped] = useState("");
  const typedId = useId();
  const setOpen = (next: boolean) => {
    setUncontrolled(next);
    setTyped("");
    onOpenChange?.(next);
  };
  const confirmed = typeToConfirm === undefined || typed.trim() === typeToConfirm;
  const [state, setState] = useState<ActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, () => setOpen(false));

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      {trigger !== undefined ? <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger> : null}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {typeToConfirm !== undefined ? (
          <div className="space-y-2">
            <Label htmlFor={typedId}>
              Type <span className="font-mono">{typeToConfirm}</span> to confirm
            </Label>
            <Input
              id={typedId}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              disabled={pending}
            />
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            disabled={pending || !confirmed}
            onClick={(event) => {
              // Stay open until the action answers.
              event.preventDefault();
              startTransition(async () => setState(await action()));
            }}
          >
            {pending ? <Spinner /> : null}
            {confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
