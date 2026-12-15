/**
 * A form's draft over a newer copy of the record it edits (issue 256): when Clavia refuses a change because the record
 * changed meanwhile, the page is read again, and the operator's edits are kept over what it holds now.
 */

/**
 * The draft `mine`, started from `base`, moved onto `theirs`: each field the operator changed from `base` keeps what
 * they left in it, and every other field takes `theirs`, so a change someone else made meanwhile shows, and is not
 * sent back over. `comparable` reads a draft as the form compares it (a textarea's lines, a trimmed name), so a field
 * only reworded in its whitespace does not count as changed.
 */
export function keepEdits<D extends Readonly<Record<string, unknown>>>(
  base: D,
  mine: D,
  theirs: D,
  comparable: (draft: D) => Readonly<Record<keyof D, unknown>> = (draft) => draft,
): D {
  const before = comparable(base);
  const after = comparable(mine);
  const kept: Record<keyof D, unknown> = { ...theirs };
  for (const field of Object.keys(mine) as (keyof D)[]) {
    if (!sameValue(before[field], after[field])) {
      kept[field] = mine[field];
    }
  }

  return kept as D;
}

/** Whether two values of a field are the same: JSON-like values, compared by what they hold. */
export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
