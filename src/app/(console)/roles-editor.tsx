"use client";

import { useId, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Modal } from "@/components/clavia";
import type { Role } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

/**
 * Choose exactly the roles someone holds, in one change: a person's roles, or a member's within an organization. The
 * page gives the words, every role there is, those held, and a server action bound to whose roles they are, taking the
 * ids chosen.
 */
export function RolesEditor({
  title,
  intro,
  roles,
  held,
  save,
}: {
  title: string;
  intro: string;
  roles: readonly Role[];
  held: readonly string[];
  save: (roleIds: string[]) => Promise<ActionState>;
}) {
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(held));
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, () => setOpen(false));

  const toggle = (roleId: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) {
        next.add(roleId);
      } else {
        next.delete(roleId);
      }

      return next;
    });

  return (
    <>
      <Button
        size="sm"
        aria-haspopup="dialog"
        onClick={() => {
          setChosen(new Set(held));
          setOpen(true);
        }}
      >
        Change roles…
      </Button>
      <Modal open={open} onDismiss={pending ? undefined : () => setOpen(false)} labelledBy={titleId}>
        <div className="cl-dialog">
          <div className="cl-dialog-head">
            <h2 id={titleId} className="cl-dialog-title">
              {title}
            </h2>
            <p className="cl-dialog-intro">{intro}</p>
          </div>
          <div className="cl-dialog-body">
            <fieldset className="cl-fieldset" disabled={pending}>
              <legend className="cl-sr-only">Roles</legend>
              <div className="cl-options">
                {roles.map((role) => (
                  <label key={role.id} className="cl-option">
                    <input
                      type="checkbox"
                      checked={chosen.has(role.id)}
                      onChange={(event) => toggle(role.id, event.target.checked)}
                    />
                    <span>
                      <span className="cl-strong">{role.name}</span>
                      {role.description !== "" ? <span className="cl-sub">{role.description}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <div className="cl-dialog-foot">
            <span>Recorded in the audit log under your name.</span>
            <div className="cl-dialog-actions">
              <Button data-autofocus disabled={pending} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={pending}
                aria-busy={pending}
                onClick={() => startTransition(async () => setState(await save([...chosen])))}
              >
                Save roles
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
