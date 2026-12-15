"use client";

import { useState, useTransition } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import { MoreMenu, type MoreMenuItem } from "@/components/clavia";
import { type AccessAtStake, deletionStops } from "@/core/api-access";

import { accessAtStake, deleteApi } from "../actions";

/** What the confirmation knows of who loses access: being counted, counted, or why it could not be. */
type Count =
  | Readonly<{ status: "counting" }>
  | Readonly<{ status: "counted"; stake: AccessAtStake }>
  | Readonly<{
      status: "failed";
      message: string;
    }>;

/**
 * What can be done to the API as a whole: the More menu, deleting last (never a system API, which Clavia refuses).
 * Deleting cannot be undone, so it asks for the API's name to be typed, and says how many applications and people lose
 * access: counted when the dialog opens, since it reads the API's roles and every application (`accessAtStake`).
 */
export function ApiActions({ apiId, name, canDelete }: { apiId: string; name: string; canDelete: boolean }) {
  const [deleting, setDeleting] = useState(false);
  const [count, setCount] = useState<Count>({ status: "counting" });
  const [, startCounting] = useTransition();
  const items: MoreMenuItem[] = canDelete
    ? [
        {
          label: "Delete API…",
          danger: true,
          onSelect: () => {
            setDeleting(true);
            setCount({ status: "counting" });
            startCounting(async () => {
              const answer = await accessAtStake(apiId);
              setCount(
                answer.stake !== null
                  ? { status: "counted", stake: answer.stake }
                  : { status: "failed", message: answer.message ?? "Clavia did not answer." },
              );
            });
          },
        },
      ]
    : [];

  return (
    <>
      <MoreMenu items={items} />
      <ConsequenceAction
        open={deleting}
        onClose={() => setDeleting(false)}
        title={`Delete ${name}?`}
        irreversible
        stops={`${stopsOf(name, count)} Its fine-grained authorization store, if it has one, is deleted with it.`}
        keeps="The roles and applications themselves, and the audit log's entries about it."
        requirement="Needs delete:resource_servers: you hold it."
        confirmWord={name}
        confirmLabel="Delete API"
        action={deleteApi.bind(null, apiId)}
      >
        Its permissions leave every role and grant, and no token is issued for it any more.
      </ConsequenceAction>
    </>
  );
}

/** What deleting stops, as far as it is counted yet. */
export function stopsOf(name: string, count: Count): string {
  switch (count.status) {
    case "counting":
      return `Tokens for ${name}. Counting who loses access…`;
    case "failed":
      return `Tokens for ${name}. Who loses access could not be counted: ${count.message}`;
    case "counted":
      return deletionStops(name, count.stake);
  }
}
