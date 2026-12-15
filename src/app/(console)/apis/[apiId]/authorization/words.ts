import type { ConsequenceDialogContent as DialogContent } from "@/components/app/consequence-action";
import type { DenialReason } from "@/core/management/schemas";

/**
 * What an API's Authorization tab says, apart from React so it is tested on its own: the two confirmations, the
 * state beside the views, and what a decision tried here comes to. Clavia's rules are its CLAUDE.md's "Authorization
 * on an API": switching off keeps the store and refuses every decision; deleting the store (`confirm=delete`) forgets
 * it with every relationship, and cannot be undone.
 */

/**
 * Switching off: every decision the API's clients ask for is refused (Clavia answers them as if nothing were
 * permitted, so they must not read it as a permit), and the store, its versions and its relationships are kept.
 */
export function switchOffDialog(name: string): DialogContent {
  return {
    title: `Switch off authorization for ${name}?`,
    children: "Its applications are refused every decision until you switch it on again.",
    steps: [
      "Every decision the API's applications ask for is refused, whatever the relationships say.",
      "Saving the model again switches it back on, with the store as it was.",
    ],
    stops: "Every permit: each question the API asks is answered with a denial.",
    keeps: "The store, every version of the model, and every relationship the API wrote.",
    requirement: "Needs update:resource_servers: you hold it.",
    confirmLabel: "Switch off",
  };
}

/** Deleting the store: every relationship and every version go with it, and nothing brings them back. */
export function deleteStoreDialog(name: string): DialogContent {
  return {
    title: `Delete the store of ${name}?`,
    children:
      "The decision engine forgets the API's store. Switching authorization on again starts from an empty store, and the API must write its relationships again.",
    irreversible: true,
    steps: [
      "Every relationship the API wrote is deleted.",
      "Every version of the model is deleted.",
      "Authorization is switched off: every decision is refused.",
    ],
    stops: "Every decision, and every relationship the API wrote: there is no copy to restore.",
    keeps: "The API itself, its permissions, roles and grants, and the clients named to speak for it.",
    requirement: "Needs update:resource_servers: you hold it.",
    confirmWord: name,
    confirmLabel: "Delete the store",
  };
}

/** What each kind of denial means, for the operator reading it, after "{who} is not a {relation} of {resource}: ". */
export const DENIALS: Readonly<Record<DenialReason, string>> = {
  no_relation: "no relationship grants it, directly or through another relation.",
  subject_inactive:
    "Clavia does not know this person or application, or the account is deactivated, so the decision engine was not asked.",
  unknown_type: "the model declares no such type, or no such relation on it.",
  condition_failed:
    "a condition could not be evaluated: it reads a fact Clavia does not hold for them, or a context member that was not sent.",
};

/** The answer to a question tried here, in one sentence. */
export function answerSentence({
  decision,
  reason,
  subject,
  relation,
  resource,
}: {
  decision: boolean;
  reason: DenialReason | null;
  subject: string;
  relation: string;
  resource: string;
}): string {
  if (decision) {
    return `${subject} is a ${relation} of ${resource}: the API's applications would be told true, and may act.`;
  }
  const why = reason === null ? "the API's store gave no reason." : DENIALS[reason];

  return `${subject} is not a ${relation} of ${resource}: ${why}`;
}

/** A ULID as the page prints it where room is short: its first six and last four characters. */
export function shortUlid(value: string): string {
  return value.length <= 12 ? value : `${value.slice(0, 6)}…${value.slice(-4)}`;
}
