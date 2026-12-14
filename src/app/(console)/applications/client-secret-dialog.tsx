"use client";

import { Identifier, SecretOnceDialog } from "@/components/clavia";

/**
 * An application's client secret, handed out once, when it is created or rotated: masked until asked, beside its
 * client ID, and closed only once the operator says it is stored. Clavia keeps only a hash: nothing shows it again.
 */
export function ClientSecretDialog({
  open,
  title,
  intro,
  clientId,
  secret,
  doneLabel,
  onDone,
}: {
  open: boolean;
  title: string;
  intro: string;
  clientId: string;
  secret: string;
  doneLabel?: string;
  onDone: () => void;
}) {
  return (
    <SecretOnceDialog
      open={open}
      title={title}
      intro={intro}
      facts={<Identifier value={clientId} label="Client ID" />}
      secretTitle="Store the client secret now"
      secret={secret}
      doneLabel={doneLabel}
      onDone={onDone}
    >
      Clavia keeps only a hash of it. If it is lost, rotate it: the application then needs the new one.
    </SecretOnceDialog>
  );
}
