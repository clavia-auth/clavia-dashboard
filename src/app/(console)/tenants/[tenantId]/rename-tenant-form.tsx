"use client";

import { useActionState, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Notice } from "@/components/clavia";
import { fieldError, IDLE } from "@/server/action-state";

import { renameTenant } from "../actions";

/** The tenant's name, the operators' word for it: a card that saves on its own. Its slug is never a field. */
export function RenameTenantForm({ tenantId, name, editable }: { tenantId: string; name: string; editable: boolean }) {
  const [state, action, pending] = useActionState(renameTenant.bind(null, tenantId), IDLE);
  useActionFeedback(state);
  // Controlled, so a refusal keeps what was typed: a form action resets its uncontrolled fields.
  const [value, setValue] = useState(name);

  return (
    <form action={action}>
      <Card
        title="Name"
        description="What operators and the audit log call it. People who sign in to the tenant never see it."
        footer={
          editable ? (
            <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
              Rename tenant
            </Button>
          ) : undefined
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:tenants</code>, which renaming needs.
          </Notice>
        ) : null}
        <fieldset disabled={!editable || pending} className="cl-form cl-fieldset">
          <Field label="Name" error={fieldError(state, "name")}>
            <input
              name="name"
              className="cl-input"
              required
              maxLength={100}
              autoComplete="off"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </Field>
        </fieldset>
      </Card>
    </form>
  );
}
