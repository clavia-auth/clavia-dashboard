"use client";

import { useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";
import { switchedOffStops } from "@/core/connections";

import { deleteConnection, refreshSamlMetadata, setConnectionEnabled } from "../actions";

type Dialog = "refresh" | "switch-on" | "switch-off" | "delete";

/**
 * What can be done to a sign-in method as a whole: the More menu, each item through its confirmation, weighted by
 * what it does. Reading the provider's metadata again is contained; switching off stops sign-in through it for every
 * application that offers it, and can be undone; deleting cannot, so it asks for the name to be typed.
 * `applications` are the names of those that offer it from their own list, or null when the operator's roles cannot
 * read applications.
 */
export function MethodActions({
  name,
  displayName,
  enabled,
  domain,
  applications,
  refreshable,
  canUpdate,
  canDelete,
}: {
  name: string;
  displayName: string;
  enabled: boolean;
  domain: boolean;
  applications: readonly string[] | null;
  refreshable: boolean;
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const opened = (which: Dialog) => ({ open: dialog === which, onClose: () => setDialog(null) });

  const items: MoreMenuItem[] = [
    ...(canUpdate && refreshable
      ? [{ label: "Refresh the provider's metadata…", onSelect: () => setDialog("refresh") }]
      : []),
    ...(canUpdate && !enabled ? [{ label: "Switch on…", onSelect: () => setDialog("switch-on") }] : []),
    ...(canUpdate && enabled ? [{ label: "Switch off…", onSelect: () => setDialog("switch-off"), danger: true }] : []),
    ...(canDelete ? [{ label: "Delete sign-in method…", onSelect: () => setDialog("delete"), danger: true }] : []),
  ];

  return (
    <>
      <MoreMenu items={items} />

      <ConsequenceAction
        {...opened("refresh")}
        title={`Read ${displayName}'s metadata again?`}
        confirmLabel="Refresh metadata"
        action={refreshSamlMetadata.bind(null, name)}
      >
        Clavia reads the identity provider&apos;s metadata URL now and pins the signing certificates it lists, after the
        provider rolled one over. Assertions signed with a certificate it no longer lists are refused from then on.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("switch-on")}
        title={`Switch on ${displayName}?`}
        confirmLabel="Switch on"
        action={setConnectionEnabled.bind(null, name, true)}
      >
        The sign-in pages of the applications that offer it show it again, and its people can sign in through it.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("switch-off")}
        title={`Switch off ${displayName}?`}
        steps={[
          `The sign-in pages stop offering ${displayName}.`,
          "People already signed in stay signed in until their session ends.",
        ]}
        stops={switchedOffStops(displayName, applications, domain)}
        keeps="Sessions already open, the accounts that belong to it, and its provisioning."
        requirement="Needs update:connections: you hold it."
        confirmLabel="Switch off"
        action={setConnectionEnabled.bind(null, name, false)}
      >
        Nobody signs in through it until you switch it on again. The accounts stay.
      </ConsequenceAction>
      <ConsequenceAction
        {...opened("delete")}
        title={`Delete ${displayName}?`}
        irreversible
        stops="This sign-in method, its provisioning tokens and its settings."
        keeps="The audit log's entries about it."
        requirement="Needs delete:connections: you hold it."
        confirmWord={name}
        confirmLabel="Delete sign-in method"
        action={deleteConnection.bind(null, name)}
      >
        Clavia refuses while any account or linked identity still belongs to it: delete or move those first. To stop it
        for now, switch it off instead.
      </ConsequenceAction>
    </>
  );
}
