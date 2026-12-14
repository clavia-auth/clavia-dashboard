"use client";

import { useState, useTransition } from "react";

import { Button, Notice } from "@/components/clavia";

import { CopyValue } from "./copy-value";
import { EncodedToken } from "./encoded-token";

/** What stands for the token until it is revealed: dots only, so not one of its characters is in the page. */
export const HIDDEN_TOKEN = "•".repeat(32);

/**
 * The operator's own access token, kept on the server until they ask for it (`reveal`, a server action) and forgotten
 * again on Hide. It is a live credential: what anyone holding it can do is said first, before the button that shows it.
 */
export function RevealToken({ reveal }: { reveal: () => Promise<string> }) {
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Notice tone="attention" title="Anyone holding this token can act as you until it expires">
        Reveal it only to debug, on a screen nobody else sees, and paste it only where you would type your password.
      </Notice>
      {token === null ? (
        <div className="cl-secret-row">
          <span className="cl-secret-value" role="img" aria-label="The token, hidden">
            {HIDDEN_TOKEN}
          </span>
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                try {
                  setToken(await reveal());
                  setFailed(false);
                } catch {
                  setFailed(true);
                }
              })
            }
          >
            {pending ? "Revealing…" : "Reveal token"}
          </Button>
        </div>
      ) : (
        <>
          <EncodedToken token={token} />
          <div className="cl-token-actions">
            <CopyValue value={token} label="Copy the token" />
            <Button variant="quiet" onClick={() => setToken(null)}>
              Hide
            </Button>
          </div>
        </>
      )}
      {failed ? (
        <p role="alert" className="cl-field-error">
          The token could not be read. Reload the page and try again.
        </p>
      ) : null}
    </>
  );
}
