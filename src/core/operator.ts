import type { CurrentSession } from "@clavia-auth/core";

import type { ManagementScope } from "@/core/management/schemas";

/** Who signed in, as Clavia's userinfo describes them. */
export type OperatorIdentity = Readonly<{
  /** The `sub` Clavia gave this person. */
  subject: string;
  name: string | null;
  email: string | null;
  picture: string | null;
}>;

/**
 * The person using the dashboard, and what their token lets them do. A page offers an
 * action only when {@link Operator.can} says so; the API checks again on every call.
 */
export class Operator {
  private readonly granted: ReadonlySet<string>;

  private constructor(
    readonly identity: OperatorIdentity,
    scopes: readonly string[],
  ) {
    this.granted = new Set(scopes);
  }

  /** The operator of a session, as `@clavia-auth/next` reads it: the person, and the scopes their token carries. */
  static of(session: CurrentSession): Operator {
    const { person } = session;

    return new Operator(
      { subject: person.sub, name: person.name, email: person.email, picture: person.picture },
      session.scopes,
    );
  }

  can(scope: ManagementScope): boolean {
    return this.granted.has(scope);
  }

  /** Every scope the token carries, in alphabetical order. */
  get scopes(): readonly string[] {
    return [...this.granted].sort();
  }

  /** A name to show: their name, else their address, else their subject. */
  get displayName(): string {
    return this.identity.name ?? this.identity.email ?? this.identity.subject;
  }

  /** One or two letters for an avatar. */
  get initials(): string {
    const words = this.displayName.split(/[\s@._-]+/).filter((word) => word.length > 0);
    const letters = words.length > 1 ? [words[0], words[1]] : [words[0] ?? "?"];

    return letters
      .map((word) => word.charAt(0).toUpperCase())
      .join("")
      .slice(0, 2);
  }
}
