import type { Permission } from "@/core/management/schemas";

/**
 * The rules of an API's Permissions tab, apart from React: what the table changes from what Clavia keeps. A value that
 * is no longer in the table is removed, which takes it from every role and grant that holds it, so saving asks first and
 * names them; a renamed value is one removed and one added, since roles and grants hold permissions by value.
 */
export type PermissionsChange = Readonly<{
  added: readonly string[];
  removed: readonly string[];
  described: readonly string[];
}>;

/** What the table's rows change, each value trimmed as Clavia keeps it; blank rows are left out. */
export function permissionsChange(
  saved: readonly Permission[],
  rows: readonly Pick<Permission, "value" | "description">[],
): PermissionsChange {
  const before = new Map(saved.map((permission) => [permission.value, permission.description]));
  const after = new Map(
    rows.map((row) => [row.value.trim(), row.description.trim()] as const).filter(([value]) => value !== ""),
  );

  return {
    added: [...after.keys()].filter((value) => !before.has(value)),
    removed: [...before.keys()].filter((value) => !after.has(value)),
    described: [...after].filter(([value, text]) => before.has(value) && before.get(value) !== text).map(([v]) => v),
  };
}

/** Whether the table differs from what Clavia keeps, blank rows and the order included. */
export function isChanged(
  saved: readonly Permission[],
  rows: readonly Pick<Permission, "value" | "description">[],
): boolean {
  return (
    rows.length !== saved.length ||
    rows.some((row, index) => row.value !== saved[index]?.value || row.description !== saved[index]?.description)
  );
}

/** "read:reports", "read:reports and export:reports", "a, b and c". */
export function listed(words: readonly string[]): string {
  return words.length <= 1 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;
}
