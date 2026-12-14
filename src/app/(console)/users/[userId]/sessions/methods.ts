/**
 * How a person signed in, from the `amr` Clavia records (RFC 8176): the words the Sessions tab's badges and the
 * Activity tab's sentences use. `hwk` and `swk` are both a passkey (a hardware or a software one); `user` only says
 * nobody was verified beside it, which the passkey already tells, so it has no word of its own; `mfa` says the
 * factors were more than one, and comes last.
 */
const BADGES: Readonly<Record<string, string>> = {
  hwk: "Passkey",
  swk: "Passkey",
  pwd: "Password",
  otp: "One-time code",
  ext: "External provider",
};

const PHRASES: Readonly<Record<string, string>> = {
  hwk: "a passkey",
  swk: "a passkey",
  pwd: "a password",
  otp: "a one-time code",
};

const UNSAID = new Set(["user", "mfa"]);

/** The badges of a sign-in, in the order its factors were given, each once, an unknown method as Clavia wrote it. */
export function signInMethods(amr: readonly string[]): string[] {
  const words = amr.filter((method) => !UNSAID.has(method)).map((method) => BADGES[method] ?? method);

  return [...new Set(words), ...(amr.includes("mfa") ? ["Two-factor"] : [])];
}

/**
 * The factors given, as part of a sentence ("a password and a one-time code"); null when none is a factor of this
 * server's own (an external provider's sign-in, said by its connection instead).
 */
export function signInPhrase(amr: readonly string[]): string | null {
  const words = [
    ...new Set(amr.filter((method) => !UNSAID.has(method) && method !== "ext").map((m) => PHRASES[m] ?? m)),
  ];
  if (words.length === 0) return null;

  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** A session's sid, short enough for a table and still told apart: its first and last four characters. */
export function shortSid(sid: string): string {
  return sid.length <= 12 ? sid : `${sid.slice(0, 4)}…${sid.slice(-4)}`;
}
