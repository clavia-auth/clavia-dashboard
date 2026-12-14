import type { ResourceServer } from "@/core/management/schemas";

/**
 * What an application's user grant on an API means, from the API's user access (Clavia's `docs/design/user-grants.md`):
 * with `granted`, the API admits only the applications holding one, each up to its grant; with `all`, it admits every
 * application and the grant is kept, unread. An application that registered itself, which nobody checked, reaches only
 * an API that accepts such applications.
 */
export function userGrantExplanation(
  api: Pick<ResourceServer, "name" | "user_access">,
  application: string,
  reachable: boolean,
): string {
  if (!reachable) {
    return `${application} registered itself and nobody checked it: ${api.name} does not accept such applications, so it is refused there whatever it is granted.`;
  }

  return api.user_access === "granted"
    ? `${api.name} admits only granted applications: a token ${application} gets there for a person carries at most what is ticked, and only what their roles and consent allow.`
    : `${api.name} admits every application acting for people, so it does not read this grant yet. It is kept, and read once the API admits only granted applications (its Access for people tab).`;
}
