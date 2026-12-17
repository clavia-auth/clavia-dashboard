"use server";

import { isManagementError } from "@/core/management/errors";
import { signedIn } from "@/server/operator";

export type UserMatch = Readonly<{ id: string; email: string; name: string | null }>;

/**
 * Accounts whose address contains `search`, for picking people (a role's holders, an organization's members): at most
 * ten, and none without `read:users` or when Clavia refuses the read.
 */
export async function findUsers(search: string): Promise<UserMatch[]> {
  const { api, operator } = await signedIn();
  const query = search.trim().slice(0, 200);
  if (!operator.can("read:users") || query === "") {
    return [];
  }
  try {
    const page = await api.users.list({ search: query, perPage: 10 });

    return page.items.map((user) => ({ id: user.id, email: user.email, name: user.name }));
  } catch (error) {
    if (isManagementError(error)) {
      return [];
    }
    throw error;
  }
}
