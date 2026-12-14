import type {
  Client,
  ConnectionStrategy,
  ManagementScope,
  ResourceServer,
  Role,
  User,
} from "@/core/management/schemas";
import { takesPassword } from "@/core/users";

/**
 * Find anything (⌘K): the rules behind the finder, apart from React and from the Management API.
 *
 * An action is a link to the page where the action lives, asking that page to open its confirmation
 * (`?do=…`). Nothing is done from the finder itself: the confirmation says what happens, as it does from the
 * page's own menu.
 */

export type FinderAction = Readonly<{ label: string; href: string }>;

export type FinderItem = Readonly<{
  title: string;
  /** What tells two items apart: an address, a client ID, an audience. */
  detail: string;
  href: string;
  actions: readonly FinderAction[];
}>;

export type FinderGroup = Readonly<{
  label: "People" | "Applications" | "APIs" | "Roles";
  items: readonly FinderItem[];
  /** The search of this group could not be made; the others stand. */
  failed?: boolean;
}>;

/** The actions a user requests of their page's More menu, by `?do=`. */
export const USER_DIALOGS = ["password-link", "reset-mfa", "deactivate"] as const;
/** The actions an application requests of its page's menu, by `?do=`. */
export const APPLICATION_DIALOGS = ["rotate"] as const;

/** What the finder needs to know of the operator: what their token reaches, and who they are. */
export type Finder = Readonly<{ can: (scope: ManagementScope) => boolean; subject: string }>;

/**
 * A person, with the actions the operator may take on their account now. `strategy` is the kind of their connection,
 * null when unknown: the password link is offered as their page's More menu offers it (`takesPassword`).
 */
export function personItem(
  user: Pick<User, "id" | "name" | "email" | "is_active" | "has_password" | "mfa_enrolled" | "connection">,
  finder: Finder,
  strategy: ConnectionStrategy | null = null,
): FinderItem {
  const name = user.name ?? user.email;
  const page = `/users/${encodeURIComponent(user.id)}`;
  const self = user.id === finder.subject;
  const actions: FinderAction[] = [];
  if (finder.can("create:user_tickets") && user.is_active && takesPassword(user.connection, strategy)) {
    actions.push({
      label: user.has_password ? `Send ${name} a password reset link` : `Invite ${name} to choose a password`,
      href: `${page}?do=password-link`,
    });
  }
  if (finder.can("update:users") && user.mfa_enrolled) {
    actions.push({ label: `Reset ${name}'s two-factor`, href: `${page}?do=reset-mfa` });
  }
  if (finder.can("update:users") && user.is_active && !self) {
    actions.push({ label: `Deactivate ${name}`, href: `${page}?do=deactivate` });
  }

  return {
    title: name,
    detail: user.name !== null ? `${user.email} · ${user.connection}` : user.connection,
    href: page,
    actions,
  };
}

/** An application, with rotating its secret when it has one and the operator may. */
export function applicationItem(
  client: Pick<Client, "client_id" | "name" | "client_type">,
  finder: Finder,
): FinderItem {
  const page = `/applications/${encodeURIComponent(client.client_id)}`;
  const actions: FinderAction[] =
    finder.can("update:clients") && client.client_type === "confidential"
      ? [{ label: `Rotate the client secret of ${client.name}`, href: `${page}?do=rotate` }]
      : [];

  return { title: client.name, detail: client.client_id, href: page, actions };
}

export function apiItem(api: Pick<ResourceServer, "id" | "name" | "identifier">): FinderItem {
  return { title: api.name, detail: api.identifier, href: `/apis/${encodeURIComponent(api.id)}`, actions: [] };
}

export function roleItem(role: Pick<Role, "id" | "name" | "description">): FinderItem {
  return { title: role.name, detail: role.description, href: `/roles/${encodeURIComponent(role.id)}`, actions: [] };
}

/**
 * People in the order the finder shows them: whoever has exactly the address typed first, then the others as the
 * API gave them. An address is matched without regard to case.
 */
export function rankPeople<T extends Pick<User, "email">>(users: readonly T[], query: string): T[] {
  const typed = query.trim().toLowerCase();
  const exact = users.filter((user) => user.email.toLowerCase() === typed);

  return [...exact, ...users.filter((user) => user.email.toLowerCase() !== typed)];
}

/** Whether a search is worth sending: two characters at least, a page of results is not. */
export function isSearchable(query: string): boolean {
  return query.trim().length >= 2;
}

/** The pages whose title or description holds every word typed, without regard to case. */
export function pagesMatching<T extends Readonly<{ title: string; description: string }>>(
  query: string,
  sections: readonly T[],
): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  return sections.filter((section) => {
    const text = `${section.title} ${section.description}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** Which confirmation a page was asked to open, if it is one it knows. */
export function requestedDialog<T extends string>(requested: string | null, known: readonly T[]): T | null {
  return requested !== null && (known as readonly string[]).includes(requested) ? (requested as T) : null;
}

/** Where the browser is: a page's path, its query (`?…` or empty) and its fragment (`#…` or empty). */
export type PageAddress = Readonly<{ pathname: string; search: string; hash: string }>;

/** The parameter a finder's action, or a button elsewhere on the page, asks a confirmation by. */
export const DIALOG_PARAMETER = "do";

/** The page's address asking for one of its confirmations (`?do=…`), every other parameter and the fragment kept. */
export function requestingDialog(address: PageAddress, dialog: string): string {
  const params = new URLSearchParams(address.search);
  params.set(DIALOG_PARAMETER, dialog);

  return `${address.pathname}?${params.toString()}${address.hash}`;
}

/**
 * The page's address once its confirmation is closed: without `do`, every other parameter and the fragment kept. Null
 * when it asks for none, so there is nothing to write.
 */
export function withoutRequestedDialog(address: PageAddress): string | null {
  const params = new URLSearchParams(address.search);
  if (!params.has(DIALOG_PARAMETER)) return null;
  params.delete(DIALOG_PARAMETER);
  const query = params.toString();

  return `${address.pathname}${query === "" ? "" : `?${query}`}${address.hash}`;
}
