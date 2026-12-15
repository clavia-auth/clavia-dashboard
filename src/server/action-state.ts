/**
 * What a server action tells the form that called it — shared by the actions (server) and
 * the forms (client), so it imports nothing server-only. `fields` holds a message per
 * form field, by the API's field name, for the field to show under itself; `at` tells two
 * identical outcomes apart, so each is announced once. `reloaded` says the change was refused
 * because what it was made from changed meanwhile, and that the page was read again: the form
 * keeps the operator's edits over Clavia's current copy (`useKeptDraft`), for them to review and
 * save again.
 */
export type ActionState =
  | Readonly<{ status: "idle" }>
  | Readonly<{ status: "success"; message: string; at: number }>
  | Readonly<{
      status: "error";
      message: string;
      fields: Readonly<Record<string, string>>;
      at: number;
      reloaded?: true;
    }>;

export const IDLE: ActionState = { status: "idle" };

/** The message for one field of a refused form, if there is one. */
export function fieldError(state: ActionState, name: string): string | undefined {
  return state.status === "error" ? state.fields[name] : undefined;
}

/** Whether the change was refused because its record changed meanwhile, and the page now shows the current one. */
export function wasReloaded(state: ActionState): boolean {
  return state.status === "error" && state.reloaded === true;
}
