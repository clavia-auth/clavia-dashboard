"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { useRequestedDialog } from "@/components/app/use-requested-dialog";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";
import { APPLICATION_DIALOGS } from "@/core/finder";

import { type CredentialsState, deleteApplication, rotateSecret } from "../actions";
import { ClientSecretDialog } from "../client-secret-dialog";

type Dialog = "rotate" | "delete";

/**
 * What can be done to the application as a whole: the More menu, deleting last. Rotating the secret breaks the
 * application until it has the new one, which is then shown once; deleting cannot be undone, so it asks for the
 * client ID to be typed. The finder's "Rotate the client secret of …" opens the same confirmation (`?do=rotate`).
 */
export function ApplicationActions({
  clientId,
  name,
  confidential,
  canUpdate,
  canDelete,
}: {
  clientId: string;
  name: string;
  confidential: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [requested, done] = useRequestedDialog(APPLICATION_DIALOGS, () => canUpdate && confidential);
  const shown = dialog ?? requested;
  const opened = (which: Dialog) => ({
    open: shown === which,
    onClose: () => {
      setDialog(null);
      done();
    },
  });

  const items: MoreMenuItem[] = [
    ...(canUpdate && confidential ? [{ label: "Rotate the client secret…", onSelect: () => setDialog("rotate") }] : []),
    ...(canDelete ? [{ label: "Delete application…", onSelect: () => setDialog("delete"), danger: true }] : []),
  ];

  return (
    <>
      <MoreMenu items={items} />

      <ConsequenceAction
        {...opened("rotate")}
        title={`Rotate the client secret of ${name}?`}
        steps={[
          "A new secret is issued and shown to you once.",
          "The current secret stops working immediately.",
          "Put the new secret in the application's configuration.",
        ]}
        stops={`The current secret, at once: ${name} cannot get tokens until it has the new one.`}
        keeps="Tokens already issued, sessions, and everything else about the application."
        requirement="Needs update:clients: you hold it."
        confirmLabel="Rotate the secret"
        action={async () => {
          const state: CredentialsState = await rotateSecret(clientId);
          if (state.credentials?.secret != null) {
            setSecret(state.credentials.secret);
          }

          return state;
        }}
      >
        Do this when the secret may have leaked. A new one is issued and shown once.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("delete")}
        title={`Delete ${name}?`}
        irreversible
        steps={[
          `${name} can no longer ask for tokens, and every token it holds stops working.`,
          "Its grants, consents, keys and sign-in settings are deleted with it.",
        ]}
        stops={`Sign-in through ${name} for everyone, and its tokens.`}
        keeps="The people who used it, and the audit log's entries about it, under its client ID."
        requirement="Needs delete:clients: you hold it."
        confirmWord={clientId}
        confirmLabel="Delete application"
        action={deleteApplication.bind(null, clientId)}
      >
        Delete an application only when nothing should sign in through it again.
      </ConsequenceAction>
      <ClientSecretDialog
        open={secret !== null}
        title={`${name} has a new client secret`}
        intro="It goes in the application's configuration in place of the old one, which no longer works."
        clientId={clientId}
        secret={secret ?? ""}
        onDone={() => setSecret(null)}
      />
    </>
  );
}
