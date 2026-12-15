import { Card, EmptyState } from "@/components/clavia";

import type { EngineRead } from "./data";

/** What a view shows when the decision engine gave it nothing to show, and why. */
export function EngineState({ read }: { read: Extract<EngineRead<unknown>, { ok: false }> }) {
  return (
    <Card>
      <EngineEmpty read={read} />
    </Card>
  );
}

/** The same, inside a card that holds more (a form above the list). */
export function EngineEmpty({ read }: { read: Extract<EngineRead<unknown>, { ok: false }> }) {
  switch (read.reason) {
    case "no_store":
      return (
        <EmptyState title="No store yet">
          Authorization was never switched on for this API, or its store was deleted. Write a model in the Model view
          and save it: the API gets a store of its own.
        </EmptyState>
      );
    case "no_engine":
      return (
        <EmptyState title="No decision engine">
          This Clavia deployment is not connected to a decision engine (OpenFGA, CLAVIA_FGA_URL), so there is nothing to
          read.
        </EmptyState>
      );
    default:
      return <EmptyState title="Nothing to show">{read.message}</EmptyState>;
  }
}
