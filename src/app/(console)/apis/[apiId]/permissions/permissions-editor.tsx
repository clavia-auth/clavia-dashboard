"use client";

import { Plus, Trash2 } from "lucide-react";
import { Suspense, use, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Button, Card, ConsequenceDialog, EmptyState, Notice } from "@/components/clavia";
import { counted, type GrantOnApi, holdersOf, type RoleOnApi } from "@/core/api-access";
import type { Permission } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import type { Part } from "../data";
import { savePermissions } from "./actions";
import { isChanged, listed, permissionsChange } from "./permissions";

type Row = Pick<Permission, "value" | "description"> & { key: number };

/** Who holds the API's permissions, as the page read them. */
export type Holders = Readonly<{ roles: Part<RoleOnApi>; grants: Part<GrantOnApi> }>;

/**
 * The API's permissions as a table of values and descriptions, saved whole with the card's button. Removing one takes it
 * from every role and grant that holds it, so saving a removal asks first and lists who loses it: the roles (and how
 * many people hold each) and the applications granted it, as themselves or for people. Who holds them is read while
 * the page shows (a promise), and only waited for when a removal is about to be saved.
 */
export function PermissionsEditor({
  apiId,
  apiName,
  permissions,
  editable,
  system = false,
  holders,
}: {
  apiId: string;
  apiName: string;
  permissions: readonly Permission[];
  editable: boolean;
  /** A system API's permissions are the server's: read only, whatever the operator's roles. */
  system?: boolean;
  /** Null where nothing can hold a permission yet: the API defines none. */
  holders: Promise<Holders> | null;
}) {
  const initial = () => permissions.map((permission, key) => ({ ...permission, key }));
  const [rows, setRows] = useState<Row[]>(initial);
  const [next, setNext] = useState(permissions.length);
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, () => setConfirming(false));
  // What Clavia holds changed (this save, or another's): the table starts again from it, the outcome kept.
  useStartOver(JSON.stringify(permissions), () => {
    setRows(initial());
    setNext(permissions.length);
  });

  const change = permissionsChange(permissions, rows);
  const changed = isChanged(permissions, rows);
  const removing = change.removed.length;
  const edit = (key: number, field: "value" | "description", value: string) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
  const save = () =>
    startTransition(async () =>
      setState(
        await savePermissions(
          apiId,
          rows.map(({ value, description }) => ({ value, description })),
        ),
      ),
    );

  return (
    <>
      {editable || system ? null : (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:resource_servers</code>, which changing them needs.
        </Notice>
      )}
      <Card
        title="Permissions"
        description="What a token for this API may carry, as scopes. Roles and grants choose among them."
        flush
        footer={
          editable ? (
            <>
              <Button
                disabled={pending}
                onClick={() => {
                  setRows((current) => [...current, { key: next, value: "", description: "" }]);
                  setNext((value) => value + 1);
                }}
              >
                <Plus size={15} aria-hidden="true" />
                Add permission
              </Button>
              {changed ? (
                <Button variant="quiet" disabled={pending} onClick={() => setRows(initial())}>
                  Discard
                </Button>
              ) : null}
              <Button
                variant="primary"
                disabled={!changed || pending}
                aria-busy={pending}
                onClick={() => (removing > 0 ? setConfirming(true) : save())}
              >
                {removing > 0 ? "Save permissions…" : "Save permissions"}
              </Button>
            </>
          ) : undefined
        }
      >
        {rows.length === 0 ? (
          <EmptyState title="No permissions yet">
            {editable
              ? "Add the first, such as read:items: until then its tokens carry nothing."
              : "Its tokens carry nothing until it defines some."}
          </EmptyState>
        ) : (
          <div className="cl-table-wrap">
            <table className={editable ? "cl-table cl-table-fields" : "cl-table"}>
              <caption className="cl-sr-only">Permissions of {apiName}</caption>
              <thead>
                <tr>
                  <th scope="col">Value</th>
                  <th scope="col">Description</th>
                  {editable ? (
                    <th scope="col">
                      <span className="cl-sr-only">Remove</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.key}>
                    <td>
                      {editable ? (
                        <input
                          className="cl-input cl-input-mono"
                          aria-label={`Permission ${index + 1} value`}
                          value={row.value}
                          placeholder="read:items"
                          autoComplete="off"
                          spellCheck={false}
                          disabled={pending}
                          onChange={(event) => edit(row.key, "value", event.target.value)}
                        />
                      ) : (
                        <code className="cl-mono">{row.value}</code>
                      )}
                    </td>
                    <td>
                      {editable ? (
                        <input
                          className="cl-input"
                          aria-label={`Permission ${index + 1} description`}
                          value={row.description}
                          placeholder="Read items"
                          autoComplete="off"
                          disabled={pending}
                          onChange={(event) => edit(row.key, "description", event.target.value)}
                        />
                      ) : (
                        <span className="cl-muted">{row.description}</span>
                      )}
                    </td>
                    {editable ? (
                      <td className="cl-row-actions">
                        <Button
                          variant="quiet"
                          size="sm"
                          aria-label={`Remove ${row.value.trim() || `permission ${index + 1}`}`}
                          disabled={pending}
                          onClick={() => setRows((current) => current.filter((each) => each.key !== row.key))}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editable ? (
        <Notice title="Removing a permission takes it from every role and grant that holds it">
          Saving lists who loses it before anything changes.
        </Notice>
      ) : null}
      <PermissionRemoval
        open={confirming}
        pending={pending}
        apiName={apiName}
        removed={change.removed}
        holders={holders}
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}

/**
 * The confirmation of a save that removes permissions: what leaves the API, who loses it (the roles and grants holding
 * it, read while the page showed), and what keeps working.
 */
export function PermissionRemoval({
  open,
  pending,
  apiName,
  removed,
  holders,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  pending: boolean;
  apiName: string;
  removed: readonly string[];
  holders: Promise<Holders> | Holders | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const one = removed.length === 1;

  return (
    <ConsequenceDialog
      open={open}
      pending={pending}
      title={
        one ? `Remove ${removed[0] ?? ""} from ${apiName}?` : `Remove ${removed.length} permissions from ${apiName}?`
      }
      steps={[
        `${listed(removed)} ${one ? "is" : "are"} no longer among ${apiName}'s permissions: no token issued or refreshed from now on carries ${one ? "it" : "them"}.`,
        `${one ? "It is" : "They are"} taken from every role and grant holding ${one ? "it" : "them"}, listed below.`,
      ]}
      stops={
        <>
          <span>Who loses {one ? "it" : "them"}:</span>
          {holders === null ? (
            <HoldersList holders={NOBODY} removed={removed} />
          ) : (
            <Suspense fallback={<span>Reading who holds {one ? "it" : "them"}…</span>}>
              <WhoLosesIt holders={holders} removed={removed} />
            </Suspense>
          )}
        </>
      }
      keeps={`The other permissions, the roles and grants themselves, and tokens issued before, until they expire. Adding ${one ? "it" : "them"} back later does not give ${one ? "it" : "them"} back to the roles.`}
      requirement="Needs update:resource_servers: you hold it."
      confirmLabel={one ? "Remove and save" : `Remove ${removed.length} and save`}
      cancelLabel="Keep editing"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      Removing a permission takes it from every role and grant that holds it.
    </ConsequenceDialog>
  );
}

const NOBODY: Holders = {
  roles: { status: "read", items: [], complete: true },
  grants: { status: "read", items: [], complete: true },
};

/** The holders, once read: a promise is waited for under the dialog's Suspense. */
function WhoLosesIt({ holders, removed }: { holders: Promise<Holders> | Holders; removed: readonly string[] }) {
  return <HoldersList holders={holders instanceof Promise ? use(holders) : holders} removed={removed} />;
}

/**
 * Who loses the removed permissions: each role holding one (by name, with how many people hold it, and which it
 * loses), then each application granted one, as itself or for people. What could not be read says why.
 */
export function HoldersList({ holders, removed }: { holders: Holders; removed: readonly string[] }) {
  const roles = holders.roles.status === "read" ? holders.roles.items : [];
  const grants = holders.grants.status === "read" ? holders.grants.items : [];
  const losing = holdersOf(removed, roles, grants);
  const known = holders.roles.status === "read" && holders.grants.status === "read";
  const partial =
    (holders.roles.status === "read" && !holders.roles.complete) ||
    (holders.grants.status === "read" && !holders.grants.complete);

  return (
    <ul className="cl-losers">
      {losing.roles.map((role) => (
        <li key={`role:${role.id}`}>
          Role <strong>{role.name}</strong>
          {role.holders === null ? null : `, held by ${counted(role.holders, "person", "people")}`}:{" "}
          <code className="cl-mono">{role.losing.join(" ")}</code>
        </li>
      ))}
      {losing.grants.map((grant) => (
        <li key={`grant:${grant.subject}:${grant.clientId}`}>
          <strong>{grant.name}</strong>, {grant.subject === "user" ? "for people" : "as itself"}:{" "}
          <code className="cl-mono">{grant.losing.join(" ")}</code>
        </li>
      ))}
      {known && losing.roles.length === 0 && losing.grants.length === 0 ? (
        <li>Nobody: no role or grant holds {removed.length === 1 ? "it" : "them"}.</li>
      ) : null}
      {holders.roles.status === "unread" ? <li>{holders.roles.reason}</li> : null}
      {holders.grants.status === "unread" ? <li>{holders.grants.reason}</li> : null}
      {partial ? <li>Only the first 500 roles and grants were read: there may be more.</li> : null}
    </ul>
  );
}
