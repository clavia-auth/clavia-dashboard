/**
 * Application metadata as rows of a key and a value, for the fields view of its editor, and back.
 *
 * A text value is edited as it is. A number, a boolean or null is edited as its JSON (`42`, `true`), so saving keeps
 * its type. An object or a list is shown as its JSON and not edited here: the JSON view edits it, so a nested value
 * is never flattened or lost.
 */

export type MetadataRow = Readonly<{
  key: string;
  /** What the operator sees and types. */
  value: string;
  kind: "text" | "literal" | "nested";
}>;

/** Keys as Clavia takes them: letters, digits, `_` and `-`. */
const KEY = /^[A-Za-z0-9_-]+$/;

export function metadataRows(metadata: Readonly<Record<string, unknown>>): MetadataRow[] {
  return Object.entries(metadata).map(([key, value]) => {
    if (typeof value === "string") return { key, value, kind: "text" };
    if (value === null || typeof value === "number" || typeof value === "boolean") {
      return { key, value: JSON.stringify(value), kind: "literal" };
    }
    return { key, value: JSON.stringify(value), kind: "nested" };
  });
}

export type RowsRead =
  Readonly<{ ok: true; metadata: Record<string, unknown> }> | Readonly<{ ok: false; row: number; problem: string }>;

/**
 * The object the rows make, or the first row that cannot be read and why. A row whose key and value are both empty is
 * a row the operator added and left: it is skipped.
 */
export function metadataFromRows(rows: readonly MetadataRow[]): RowsRead {
  const metadata: Record<string, unknown> = {};
  for (const [index, row] of rows.entries()) {
    const key = row.key.trim();
    if (key === "" && row.value.trim() === "") continue;
    if (!KEY.test(key)) {
      return { ok: false, row: index, problem: "A key is letters, digits, _ and - only." };
    }
    if (Object.hasOwn(metadata, key)) {
      return { ok: false, row: index, problem: `“${key}” is there twice.` };
    }
    if (row.kind === "text") {
      metadata[key] = row.value;
      continue;
    }
    try {
      const value: unknown = JSON.parse(row.value);
      if (row.kind === "literal" && !(value === null || ["number", "boolean"].includes(typeof value))) {
        return { ok: false, row: index, problem: "A number, true, false or null." };
      }
      metadata[key] = value;
    } catch {
      return { ok: false, row: index, problem: "Not valid JSON." };
    }
  }

  return { ok: true, metadata };
}
