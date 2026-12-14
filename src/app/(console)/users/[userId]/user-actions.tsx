"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { useRequestedDialog } from "@/components/app/use-requested-dialog";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";
import { USER_DIALOGS } from "@/core/finder";

import { deleteUser, resetMfa, sendPasswordLink, setActive } from "../actions";

type Dialog = "deactivate" | "reactivate" | "reset-mfa" | "password-link" | "delete";

/**
 * What can be done to the account as a whole: the More menu, the destructive actions last, each through its
 * confirmation, weighted by what it does. Deleting cannot be undone, so it asks for the address to be typed. The
 * finder's actions open the same confirmations, by the page's address (`?do=`). The password link is the layout's to
 * allow (`canSendPasswordLink`): the scope, and an account whose password counts (`takesPassword`).
 */
export function UserActions({
  userId,
  email,
  name,
  active,
  mfaEnrolled,
  hasPassword,
  canUpdate,
  canSendPasswordLink,
  canDelete,
  isSelf,
}: {
  userId: string;
  email: string;
  name: string;
  active: boolean;
  mfaEnrolled: boolean;
  hasPassword: boolean;
  canUpdate: boolean;
  canSendPasswordLink: boolean;
  canDelete: boolean;
  isSelf: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [requested, done] = useRequestedDialog(USER_DIALOGS, (asked) =>
    asked === "password-link"
      ? canSendPasswordLink && active
      : asked === "reset-mfa"
        ? canUpdate && mfaEnrolled
        : canUpdate && active && !isSelf,
  );
  const shown = dialog ?? requested;
  const opened = (which: Dialog) => ({
    open: shown === which,
    onClose: () => {
      setDialog(null);
      done();
    },
  });
  const yourself = isSelf ? "Not your own account: another administrator can." : undefined;

  const items: MoreMenuItem[] = [
    ...(canSendPasswordLink
      ? [
          {
            label: hasPassword ? "Send a password reset link…" : "Send an invitation to choose a password…",
            onSelect: () => setDialog("password-link"),
            disabledReason: active ? undefined : "The account is deactivated.",
          },
        ]
      : []),
    ...(canUpdate && mfaEnrolled ? [{ label: "Reset two-factor…", onSelect: () => setDialog("reset-mfa") }] : []),
    ...(canUpdate && !active ? [{ label: "Reactivate…", onSelect: () => setDialog("reactivate") }] : []),
    ...(canUpdate && active
      ? [{ label: "Deactivate…", onSelect: () => setDialog("deactivate"), danger: true, disabledReason: yourself }]
      : []),
    ...(canDelete
      ? [{ label: "Delete user…", onSelect: () => setDialog("delete"), danger: true, disabledReason: yourself }]
      : []),
  ];

  return (
    <>
      <MoreMenu items={items} />

      <ConsequenceAction
        {...opened("password-link")}
        title={hasPassword ? `Send ${name} a password reset link?` : `Invite ${name} to choose a password?`}
        steps={[
          `${email} gets an email with a one-time link, good for an hour.`,
          hasPassword
            ? "Choosing a new password signs them out everywhere. Their current one works until they do."
            : "Choosing a password confirms their address too.",
        ]}
        confirmLabel={hasPassword ? "Send the link" : "Send the invitation"}
        action={sendPasswordLink.bind(null, userId)}
      />
      <ConsequenceAction
        {...opened("reset-mfa")}
        title={`Reset ${name}'s two-factor?`}
        stops="Their authenticator app and every recovery code."
        keeps="Their passkeys and their password."
        requirement="Needs update:users: you hold it."
        confirmLabel="Reset two-factor"
        action={resetMfa.bind(null, userId)}
      >
        For someone who lost both their device and their recovery codes. Check who is asking before you do this: it is a
        way into the account.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("reactivate")}
        title={`Reactivate ${name}?`}
        confirmLabel="Reactivate"
        action={setActive.bind(null, userId, true)}
      >
        They can sign in again with the credentials they had.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("deactivate")}
        title={`Deactivate ${name}?`}
        steps={["They are signed out everywhere, and every application is told.", "Signing in is refused until then."]}
        stops="Every session of theirs, and their tokens wherever an API checks the account."
        keeps="Their account, roles, passkeys and history, ready for reactivation."
        requirement="Needs update:users: you hold it."
        confirmLabel="Deactivate"
        action={setActive.bind(null, userId, false)}
      >
        They cannot sign in until someone reactivates the account. Nothing is deleted.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("delete")}
        title={`Delete ${name}?`}
        irreversible
        steps={[
          "They are signed out of every application, and each is told.",
          "The account and everything attached to it is deleted: passkeys, linked accounts, consents.",
        ]}
        stops="Every session and token of theirs, at once."
        keeps="The audit log's entries about them, under their user ID."
        requirement="Needs delete:users: you hold it."
        confirmWord={email}
        confirmLabel="Delete user"
        action={deleteUser.bind(null, userId)}
      >
        Delete an account only when the person should never sign in again. To stop them for now, deactivate it instead.
      </ConsequenceAction>
    </>
  );
}
