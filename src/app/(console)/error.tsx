"use client";

import { Button, Card, EmptyState, Identifier } from "@/components/clavia";

/**
 * When a page could not be built: the Management API down, a refusal the page cannot show otherwise (a step-up
 * refused to a session too young to be sent round), an answer it did not expect. What went wrong is in the server's
 * log under `digest`; the browser is told nothing more, and the operator gets the reference to give. The title says
 * only what is true in every one of those cases.
 */
export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState
        title="This page could not be loaded"
        action={
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
        }
      >
        Nothing was changed. Try again in a moment; if it keeps failing, give this reference to whoever runs the server.
      </EmptyState>
      {error.digest !== undefined ? (
        <div className="cl-error-reference">
          <Identifier value={error.digest} label="Reference" />
        </div>
      ) : null}
    </Card>
  );
}
