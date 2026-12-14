"use client";

import { useState, useTransition } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Badge, Button, Card, ChangeBar, Identifier, Notice } from "@/components/clavia";
import type { ResourceServer } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { saveRolePermissions } from "../../actions";
import { changeBarText, fromPermissionKey, holdersPhrase, permissionChanges, permissionKey } from "../../words";

type Api = Pick<ResourceServer, "id" | "name" | "identifier" | "is_system" | "enforce_policies" | "permissions">;

/**
 * Every API's permissions, one card per API, ticked for what the role grants. The page saves as a whole through the
 * change bar, which says what saving does to the role's holders; taking a permission away from people who hold the
 * role is confirmed first, naming what they lose. A role a directory may grant cannot hold a system API's
 * permission, which Clavia refuses: those cards say so instead of offering it.
 */
export function PermissionsEditor({
  roleId,
  roleName,
  holders,
  provisionable,
  apis,
  granted,
  editable,
}: {
  roleId: string;
  roleName: string;
  holders: number | null;
  provisionable: boolean;
  apis: readonly Api[];
  /** The role's permissions, as `permissionKey`s, on every API, those not shown here included. */
  granted: readonly string[];
  editable: boolean;
}) {
  const before = new Set(granted);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(granted));
  const [state, setState] = useState<ActionState>(IDLE);
  const [saving, startSaving] = useTransition();
  const [confirming, setConfirming] = useState(false);
  useActionFeedback(state);
  const changes = permissionChanges(before, chosen);
  const changed = changes.added.length + changes.removed.length > 0;
  const bar = changeBarText(roleName, holders, changes);
  const save = () => saveRolePermissions(roleId, [...chosen].map(fromPermissionKey));

  const set = (keys: readonly string[], on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }

      return next;
    });

  return (
    <>
      {!editable ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:roles</code>, which changing what the role grants
          needs.
        </Notice>
      ) : null}
      {apis.map((api) => (
        <ApiPermissions
          key={api.id}
          api={api}
          chosen={chosen}
          editable={editable && !saving}
          refused={provisionable && api.is_system}
          onChange={set}
        />
      ))}
      {editable && changed ? (
        <ChangeBar
          title={bar.title}
          saveLabel="Save permissions"
          saving={saving}
          onDiscard={() => setChosen(new Set(granted))}
          onSave={() => {
            if (changes.removed.length > 0 && holders !== 0) {
              setConfirming(true);
            } else {
              startSaving(async () => setState(await save()));
            }
          }}
        >
          {bar.body}
        </ChangeBar>
      ) : null}
      <ConsequenceAction
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`Take ${changes.removed.length === 1 ? "a permission" : `${changes.removed.length} permissions`} from ${roleName}?`}
        steps={[
          `${holders === null ? "Its holders lose" : holders === 1 ? "The one person holding it loses" : `Its ${holdersPhrase(holders)} lose`} ${changes.removed.length === 1 ? "it" : "them"} from their next token, unless another of their roles grants ${changes.removed.length === 1 ? "it" : "them"}.`,
          ...(changes.added.length > 0
            ? [
                `They get the ${changes.added.length === 1 ? "permission" : `${changes.added.length} permissions`} you added.`,
              ]
            : []),
          "Tokens issued before keep their scopes until they expire.",
        ]}
        stops={<RemovedList keys={changes.removed} apis={apis} />}
        keeps="The role's other permissions, its holders, and their other roles."
        requirement="Needs update:roles: you hold it. Give the permissions back to undo it."
        confirmLabel="Save permissions"
        action={save}
      />
    </>
  );
}

/** One API's card: its name, its audience, whether it enforces roles, and its permissions to tick. */
function ApiPermissions({
  api,
  chosen,
  editable,
  refused,
  onChange,
}: {
  api: Api;
  chosen: ReadonlySet<string>;
  editable: boolean;
  /** A directory may grant the role, and this is a system API: Clavia refuses it any permission here. */
  refused: boolean;
  onChange: (keys: readonly string[], on: boolean) => void;
}) {
  const keys = api.permissions.map((permission) =>
    permissionKey({ resource_server_id: api.id, value: permission.value }),
  );
  const all = keys.length > 0 && keys.every((key) => chosen.has(key));
  const offered = editable && !refused && keys.length > 0;

  return (
    <Card
      title={api.name}
      description={
        <span className="cl-head-meta">
          <Identifier value={api.identifier} label="Audience" />
          {api.enforce_policies ? (
            <Badge outline>Enforces roles</Badge>
          ) : (
            <>
              <Badge outline>Does not enforce roles</Badge>
              <span>Its tokens carry what applications ask for, whatever the roles.</span>
            </>
          )}
        </span>
      }
      actions={
        offered ? (
          <Button
            variant="quiet"
            size="sm"
            aria-label={all ? `Clear every permission of ${api.name}` : `Choose every permission of ${api.name}`}
            onClick={() => onChange(keys, !all)}
          >
            {all ? "Clear all" : "Choose all"}
          </Button>
        ) : undefined
      }
    >
      {refused ? (
        <Notice title="Not for a role a directory may grant">
          A directory&apos;s group could then make someone an administrator of this server, so Clavia refuses it. Turn
          off “A directory may grant it” in Settings first.
        </Notice>
      ) : null}
      {api.permissions.length === 0 ? (
        <p className="cl-card-desc">This API defines no permission yet: add them on its Permissions tab.</p>
      ) : (
        <fieldset className="cl-fieldset" disabled={!editable || refused}>
          <legend className="cl-sr-only">Permissions of {api.name}</legend>
          <div className="cl-checks">
            {api.permissions.map((permission, index) => (
              <label key={permission.value}>
                <input
                  type="checkbox"
                  checked={chosen.has(keys[index] ?? "")}
                  onChange={(event) => onChange([keys[index] ?? ""], event.target.checked)}
                />
                <span>
                  <code className="cl-mono">{permission.value}</code>
                  {permission.description !== "" ? <span className="cl-sub">{permission.description}</span> : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </Card>
  );
}

/** The permissions a save takes away, by API: what the holders stop getting. */
function RemovedList({ keys, apis }: { keys: readonly string[]; apis: readonly Api[] }) {
  const names = new Map(apis.map((api) => [api.id, api.name]));

  return (
    <ul className="cl-steps">
      {keys.map((key) => {
        const { resource_server_id, value } = fromPermissionKey(key);

        return (
          <li key={key}>
            <code className="cl-word">{value}</code> on {names.get(resource_server_id) ?? resource_server_id}
          </li>
        );
      })}
    </ul>
  );
}
