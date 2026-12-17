"use client";

import { useState } from "react";

/**
 * A field filled from another as it is typed (a tenant's slug from its name), until the operator types in it; emptied,
 * it follows again from the next change to its source. Emptying it does not fill it at once, so the operator can clear
 * it and type their own.
 */
export function useDerivedField(
  source: string,
  derive: (source: string) => string,
): { value: string; onChange: (value: string) => void } {
  const [typed, setTyped] = useState<string | null>(null);
  const [from, setFrom] = useState(source);
  // Adjusted while rendering, as React advises for state that follows a prop: no effect, no second paint.
  if (from !== source) {
    setFrom(source);
    if (typed === "") {
      setTyped(null);
    }
  }

  return { value: typed ?? derive(source), onChange: setTyped };
}
