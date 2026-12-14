"use client";

import { useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Badge, Button, Card, ConsequenceDialog, Notice, StatusChip } from "@/components/clavia";
import { KIND_LABELS, METHOD_STATE_LABELS, methodState } from "@/core/connections";
import type { Connection } from "@/core/management/schemas";
import { type ActionState, IDLE } from "@/server/action-state";

import { saveSignInMethods } from "./actions";
import { methodsChange, names } from "./methods";

const CHIPS = { on: "in-place", off: "recommended", "needs-setup": "attention" } as const;

/**
 * The sign-in methods the application offers, one switch each, saved together with the card's own button. Taking one
 * away breaks sign-in through it, so saving that is confirmed first, saying what stops; offering none says nobody
 * can sign in to it.
 */
export function SignInMethodsForm({
  clientId,
  name,
  connections,
  enabled,
  editable,
}: {
  clientId: string;
  name: string;
  connections: readonly Connection[];
  enabled: readonly string[];
  editable: boolean;
}) {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(enabled));
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state, () => setConfirming(false));
  // The methods the application offers changed (this save, or another's): the choice starts again from them.
  useStartOver(enabled.join(" "), () => setChosen(new Set(enabled)));
  const change = methodsChange(connections, enabled, chosen);
  const changed = change.added.length > 0 || change.removed.length > 0;
  const save = () => startTransition(async () => setState(await saveSignInMethods(clientId, [...chosen])));

  const toggle = (connection: string, on: boolean) =>
    setChosen((current) => {
      const next = new Set(current);
      if (on) {
        next.add(connection);
      } else {
        next.delete(connection);
      }

      return next;
    });

  return (
    <Card
      title="Sign-in methods"
      description={`What the sign-in page of ${name} offers, and nothing else. A session made another way does not count for it: the person signs in again.`}
      footer={
        editable ? (
          <>
            <Button variant="quiet" disabled={!changed || pending} onClick={() => setChosen(new Set(enabled))}>
              Discard
            </Button>
            <Button
              variant="primary"
              disabled={!changed || pending}
              aria-busy={pending}
              onClick={() => (change.removed.length > 0 ? setConfirming(true) : save())}
            >
              Save sign-in methods
            </Button>
          </>
        ) : null
      }
      flush
    >
      {!editable ? (
        <div className="cl-card-notice">
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:clients</code>, which changing what an application
            offers needs.
          </Notice>
        </div>
      ) : null}
      {editable && changed && change.none ? (
        <div className="cl-card-notice">
          <Notice tone="attention" title="No sign-in method">
            {`Saved like this, ${name} offers nothing: nobody can sign in to it.`}
          </Notice>
        </div>
      ) : editable && change.noneWorks ? (
        <div className="cl-card-notice">
          <Notice tone="attention" title="None of them works now">
            {`Every method ${name} offers is Off or Needs setup: nobody can sign in to it until one is switched on or set up, on its own page.`}
          </Notice>
        </div>
      ) : null}
      {connections.length === 0 ? (
        <p className="cl-card-notice cl-muted">No sign-in method exists yet. Add one under Sign-in methods.</p>
      ) : (
        <div className="cl-table-wrap">
          <table className="cl-table">
            <thead>
              <tr>
                <th scope="col">Sign-in method</th>
                <th scope="col">Kind</th>
                <th scope="col">State</th>
                <th scope="col">Offered</th>
              </tr>
            </thead>
            <tbody>
              {connections.map((connection) => {
                const methodOn = methodState(connection);
                const offered = chosen.has(connection.name);

                return (
                  <tr key={connection.name}>
                    <td>
                      <span className="cl-strong">{connection.display_name}</span>
                      <span className="cl-sub cl-mono">{connection.name}</span>
                    </td>
                    <td>
                      <Badge>{KIND_LABELS[connection.strategy]}</Badge>
                    </td>
                    <td>
                      <StatusChip state={CHIPS[methodOn]}>{METHOD_STATE_LABELS[methodOn]}</StatusChip>
                      {methodOn === "off" ? (
                        <span className="cl-sub">Switched off for every application</span>
                      ) : methodOn === "needs-setup" ? (
                        <span className="cl-sub">On, but it cannot sign anyone in yet</span>
                      ) : null}
                    </td>
                    <td>
                      {editable ? (
                        <input
                          type="checkbox"
                          role="switch"
                          className="cl-switch"
                          aria-label={`Offer ${connection.display_name}`}
                          checked={offered}
                          disabled={pending}
                          onChange={(event) => toggle(connection.name, event.target.checked)}
                        />
                      ) : offered ? (
                        "Offered"
                      ) : (
                        <span className="cl-muted">Not offered</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConsequenceDialog
        open={confirming}
        pending={pending}
        title={change.none ? `Offer no sign-in method in ${name}?` : `Stop offering ${names(change.removed)}?`}
        steps={[
          change.none
            ? `The sign-in page of ${name} offers nothing: nobody can sign in to it.`
            : `The sign-in page of ${name} no longer offers ${names(change.removed)}.`,
          ...(change.added.length > 0 ? [`It offers ${names(change.added)} from now on.`] : []),
          "A session made through a method it no longer offers does not count for it: the person signs in again.",
        ]}
        stops={
          change.none
            ? `Signing in to ${name}.`
            : `Signing in to ${name} with ${names(change.removed)}. People whose account is there cannot sign in to it.`
        }
        keeps="The accounts, and the tokens already issued to it: nothing is revoked. Offer the method again to undo."
        requirement="Needs update:clients: you hold it."
        confirmLabel="Save sign-in methods"
        onConfirm={save}
        onCancel={() => setConfirming(false)}
      />
    </Card>
  );
}
