"use client";

import { useActionState, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Notice } from "@/components/clavia";
import type { Organization } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { updateOrganization } from "../actions";

/** Its name, which a request names it by, and its display name, which pages and tokens show: a card saving on its own. */
export function OrganizationSettingsForm({
  organization,
  editable,
}: {
  organization: Organization;
  editable: boolean;
}) {
  const [state, action, pending] = useActionState(updateOrganization.bind(null, organization.id), IDLE);
  useActionFeedback(state);
  // Controlled, so a refusal keeps what was typed: a form action resets its uncontrolled fields.
  const [name, setName] = useState(organization.name);
  const [displayName, setDisplayName] = useState(organization.display_name);

  return (
    <form action={action}>
      <Card
        title="Settings"
        description="Its id never changes, and is what tokens carry. Its name and display name can."
        footer={
          editable ? (
            <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
              Save organization
            </Button>
          ) : undefined
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:organizations</code>, which changing this needs.
          </Notice>
        ) : null}
        <fieldset disabled={!editable || pending} className="cl-form cl-fieldset">
          <Field
            label="Name"
            help="What a request names it by (organization=…). Renaming it breaks a link that names the old one."
            error={fieldError(state, "name")}
          >
            <input
              name="name"
              className="cl-input cl-input-mono"
              required
              maxLength={50}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field
            label="Display name"
            help="What sign-in pages and tokens (org_name) show."
            error={fieldError(state, "display_name")}
          >
            <input
              name="display_name"
              className="cl-input"
              required
              maxLength={255}
              autoComplete="off"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </Field>
        </fieldset>
      </Card>
    </form>
  );
}
