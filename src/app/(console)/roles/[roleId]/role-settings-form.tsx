"use client";

import { useActionState, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Notice, Switch } from "@/components/clavia";
import type { RoleWithPermissions } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { updateRole } from "../actions";
import { namesList } from "../words";

/**
 * The role's name, what it is for, and whether a directory may grant it: a card that saves on its own. A role
 * holding a system API's permission (`blockingApis`) cannot be granted by a directory, which Clavia refuses, so the
 * switch is off and says which API stands in the way.
 */
export function RoleSettingsForm({
  role,
  editable,
  blockingApis,
}: {
  role: RoleWithPermissions;
  editable: boolean;
  blockingApis: readonly string[];
}) {
  const [state, action, pending] = useActionState(updateRole.bind(null, role.id), IDLE);
  useActionFeedback(state);
  // Controlled, so a refusal keeps what was typed: a form action resets its uncontrolled fields.
  const [name, setName] = useState(role.name);
  const [description, setDescription] = useState(role.description);
  const blocked = blockingApis.length > 0;
  const group = name.trim() === "" ? role.name : name.trim();

  return (
    <form action={action}>
      <Card
        title="Settings"
        description="What the role is called and what it is for. People see neither; operators and audit entries do."
        footer={
          editable ? (
            <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
              Save role
            </Button>
          ) : undefined
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:roles</code>, which changing this needs.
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
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="Description" optional error={fieldError(state, "description")}>
            <input
              name="description"
              className="cl-input"
              maxLength={500}
              autoComplete="off"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
          <Switch
            label="A directory may grant it"
            name="provisionable"
            defaultChecked={role.provisionable && !blocked}
            disabled={blocked}
            help={
              blocked
                ? `Not for this role: it grants permissions on ${namesList(blockingApis)}, which no directory may give. Take them away on the Permissions tab first.`
                : `A SCIM group named exactly “${group}” gives this role to its members. A role holding a Management API permission can never be granted this way.`
            }
          />
        </fieldset>
      </Card>
    </form>
  );
}
