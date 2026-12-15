/**
 * What the dashboard says when Clavia refuses a change because the record changed while it was made (issue 256):
 * Clavia works a `PATCH` of a client or a connection out from the record as it first read it, and refuses to save
 * over a change committed meanwhile. The page is read again, and the form keeps what the operator changed.
 */

export type ChangedThing = "application" | "sign-in method";

/** Who can change each kind of record beside the operator: a self-registered application changes itself (RFC 7592). */
const WHO: Readonly<Record<ChangedThing, string>> = {
  application: "by another operator or by the application itself",
  "sign-in method": "by another operator",
};

/** For a form: nothing was saved, the page shows the record as it is now, and the operator's changes are kept. */
export function changedMeanwhile(thing: ChangedThing): string {
  return `This ${thing} was changed while you were editing it, ${WHO[thing]}, so your changes were not saved. What is shown now is the ${thing} as it is, with your changes kept: review them and save again.`;
}

/** For a switch: nothing was done, and the page shows the record as it is now. */
export function switchedMeanwhile(thing: ChangedThing, on: boolean): string {
  return `This ${thing} was changed while you were switching it ${on ? "on" : "off"}, ${WHO[thing]}, so nothing was done. What is shown now is the ${thing} as it is: switch it again if you still want to.`;
}

/** The generic sentence, for a change whose action named no record. */
export const CHANGED_MEANWHILE =
  "This was changed while you were editing it, so your changes were not saved. What is shown now is how it is, with your changes kept: review them and save again.";

/** The title of the notice a form shows above the kept changes. */
export const CHANGED_MEANWHILE_TITLE = "Changed while you were editing";
