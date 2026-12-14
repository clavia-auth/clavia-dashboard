import type { Connection, ConnectionStrategy } from "@/core/management/schemas";

/**
 * What an application's Sign-in methods tab says of each connection, from what Clavia's Management API gives. The
 * kinds and the states are the words of the Sign-in methods section (#152): one word for each state on every page.
 */

/** The kinds, as the Sign-in methods section names them. */
export const KIND_LABELS: Readonly<Record<ConnectionStrategy, string>> = {
  database: "Password pool",
  social: "Social",
  passwordless: "Passwordless",
  oidc: "OpenID Connect",
  saml: "SAML",
};

export type MethodState = "on" | "off" | "needs-setup";

/** The one word for each state of a sign-in method. */
export const METHOD_STATE_LABELS: Readonly<Record<MethodState, string>> = {
  on: "On",
  off: "Off",
  "needs-setup": "Needs setup",
};

/**
 * A sign-in method's state. Switched off, it is Off whatever else is true: nobody signs in through it, in any
 * application. Switched on but unable to work (`usable` false: a social provider without the deployment's
 * credentials, the email one without mail, an OpenID Connect one whose secret no longer decrypts), it Needs setup.
 * Otherwise the sign-in pages offer it.
 */
export function methodState(connection: Pick<Connection, "is_enabled" | "usable">): MethodState {
  if (!connection.is_enabled) return "off";

  return connection.usable ? "on" : "needs-setup";
}

/** What saving the switches changes: the methods it starts and stops offering, and what it offers after. */
export type MethodsChange = Readonly<{
  added: readonly Connection[];
  removed: readonly Connection[];
  /** It offers nothing after: nobody can sign in to it. */
  none: boolean;
  /** It offers something, but none of it works now: nobody can sign in to it until one is set up or switched on. */
  noneWorks: boolean;
}>;

/** The change from what Clavia holds (`saved`) to what the switches say (`chosen`), in the list's order. */
export function methodsChange(
  connections: readonly Connection[],
  saved: readonly string[],
  chosen: ReadonlySet<string>,
): MethodsChange {
  const before = new Set(saved);
  const offered = connections.filter((connection) => chosen.has(connection.name));

  return {
    added: offered.filter((connection) => !before.has(connection.name)),
    removed: connections.filter((connection) => before.has(connection.name) && !chosen.has(connection.name)),
    none: chosen.size === 0,
    noneWorks: offered.length > 0 && offered.every((connection) => methodState(connection) !== "on"),
  };
}

/** "Google", "Google and GitHub", "Google, GitHub and Okta". */
export function names(connections: readonly Pick<Connection, "display_name">[]): string {
  const all = connections.map((connection) => connection.display_name);
  if (all.length <= 1) return all.join("");

  return `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
}
