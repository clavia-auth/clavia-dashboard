"use client";

import { useId, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Modal } from "@/components/clavia";
import type { Role } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { replaceRoles } from "../../actions";

/** Choose exactly the roles the account holds: given and taken in one change, on the person's next token. */
export function RolesEditor({
  userId,
  name,
  roles,
  held,
}: {
  userId: string;
  name: string;
  roles: readonly Role[];
  held: readonly string[];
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
              {`Change ${name}'s roles`}
            </h2>
            <p className="cl-dialog-intro">
              What they hold decides what their tokens may carry, on every API that enforces roles. A change applies
              from their next token.
            </p>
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
                onClick={() => startTransition(async () => setState(await replaceRoles(userId, [...chosen])))}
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
