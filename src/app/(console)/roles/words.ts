/**
 * The roles section's rules and words, apart from React so they are tested on their own: who holds a role, what a
 * change of its permissions does to them, and which APIs a directory's role may not reach.
 */

/** A permission of one API, as a role holds it and as the Management API takes it back. */
export type PermissionRef = Readonly<{ resource_server_id: string; value: string }>;

/** One key per permission: a value is only unique within its API. */
export function permissionKey(permission: PermissionRef): string {
  return `${permission.resource_server_id}\u0000${permission.value}`;
}

export function fromPermissionKey(key: string): PermissionRef {
  const at = key.indexOf("\u0000");

  return { resource_server_id: key.slice(0, at), value: key.slice(at + 1) };
}

/** "nobody", "1 holder", "1,204 holders"; "its holders" when the count is not known. */
export function holdersPhrase(count: number | null): string {
  if (count === null) return "its holders";
  if (count === 0) return "nobody";

  return count === 1 ? "1 holder" : `${count.toLocaleString("en")} holders`;
}

export type PermissionChanges = Readonly<{ added: readonly string[]; removed: readonly string[] }>;

/** What ticking and unticking changed, as permission keys: added and removed, in the order they were before. */
export function permissionChanges(before: ReadonlySet<string>, after: ReadonlySet<string>): PermissionChanges {
  return {
    added: [...after].filter((key) => !before.has(key)),
    removed: [...before].filter((key) => !after.has(key)),
  };
}

const TOKENS_BEFORE = "Tokens issued before keep their scopes until they expire.";

/**
 * What the change bar says of unsaved permissions: how many changes, then what saving does to the people who hold
 * the role, and who loses what a removal takes, unless another of their roles grants it.
 */
export function changeBarText(
  role: string,
  holders: number | null,
  { added, removed }: PermissionChanges,
): { title: string; body: string } {
  const count = added.length + removed.length;
  const parts = [
    added.length > 0 ? `${added.length} added` : null,
    removed.length > 0 ? `${removed.length} removed` : null,
  ].filter((part) => part !== null);
  const title = `${count} unsaved ${count === 1 ? "change" : "changes"}: ${parts.join(", ")}`;

  if (holders === 0) {
    return { title, body: `Nobody holds ${role} yet, so saving changes no one's token.` };
  }
  const one = holders === 1;
  const who =
    holders === null
      ? `${role}'s holders`
      : one
        ? `The one person holding ${role}`
        : `${role}'s ${holdersPhrase(holders)}`;
  const [get, lose] = one ? ["gets", "loses"] : ["get", "lose"];
  const them = (keys: readonly string[]) => (keys.length === 1 ? "it" : "them");
  const what =
    removed.length === 0
      ? `${who} ${get} ${them(added)} in their next token.`
      : added.length === 0
        ? `${who} ${lose} ${them(removed)} from their next token, unless another of their roles grants ${them(removed)}.`
        : `${who} ${get} the new ones and ${lose} the others from their next token, unless another of their roles grants them.`;

  return { title, body: `${what} ${TOKENS_BEFORE}` };
}

/**
 * The system APIs (the Management API) a role holds a permission on, by name: a role a directory may grant must
 * hold none, which Clavia enforces, so the switch says which ones stand in the way.
 */
export function systemApisHeld(
  permissions: readonly PermissionRef[],
  apis: readonly Readonly<{ id: string; name: string; is_system: boolean }>[],
): string[] {
  const held = new Set(permissions.map((permission) => permission.resource_server_id));

  return apis.filter((api) => api.is_system && held.has(api.id)).map((api) => api.name);
}

/** "Clavia Management API", "Clavia Management API and Clavia Authorization API". */
export function namesList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";

  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
