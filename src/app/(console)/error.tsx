"use client";

import { Button, Card, EmptyState, Identifier } from "@/components/clavia";

/**
 * When a page could not be built: the Management API down, an answer it did not expect. What went wrong is in the
 * server's log under `digest`; the browser is told nothing more, and the operator gets the reference to give.
 */
export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <EmptyState
        title="Clavia did not answer"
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
