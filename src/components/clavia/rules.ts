/**
 * The rules behind the Clavia components, apart from React so they are tested on their own.
 */

/** The four states. Each always shows a word and a shape, never colour alone. */
export const STATES = {
  "in-place": { label: "In place", icon: "check" },
  attention: { label: "Needs attention", icon: "alert" },
  recommended: { label: "Recommended", icon: "info" },
  irreversible: { label: "Cannot be undone", icon: "trash" },
} as const;

export type State = keyof typeof STATES;

export function isState(value: string): value is State {
  return Object.hasOwn(STATES, value);
}

/**
 * Whether a confirmation may go ahead: always without a word to type, and only once the word is typed
 * exactly otherwise. Exactly means case and spaces too: the word is the thing's own name, and a near
 * match is how the wrong thing gets deleted.
 */
export function canConfirm(word: string | undefined, typed: string): boolean {
  return !word || typed === word;
}

/**
 * A secret as it shows before it is revealed: its first six and last four characters around a run of
 * dots, so the operator can tell two secrets apart without the secret being on screen. A short value
 * shows nothing of itself.
 */
export function maskSecret(value: string): string {
  if (value.length <= 10) return "•".repeat(8);
  return value.slice(0, 6) + "•".repeat(Math.max(8, value.length - 10)) + value.slice(-4);
}
