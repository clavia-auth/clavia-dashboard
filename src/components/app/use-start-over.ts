"use client";

import { useState } from "react";

/**
 * Start a form's draft again from what Clavia holds whenever `version` (a string standing for the saved value) changes,
 * without remounting the form. A `key` on the saved value would remount it, and with it the state holding the save's
 * own outcome: whether its confirmation survives would then depend on whether React renders the outcome before the
 * refreshed page (#183, #191). This is React's "adjusting some state when a prop changes": the reset happens in the
 * render that sees the new value, before anything is painted, and touches only the state `startOver` sets.
 *
 * `startOver` sets the component's own state only, never another component's.
 */
export function useStartOver(version: string, startOver: () => void): void {
  const [seen, setSeen] = useState(version);
  if (seen !== version) {
    setSeen(version);
    startOver();
  }
}
