"use client";

import { useDeferredValue, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Button, Card, EmptyState, Notice } from "@/components/clavia";
import { decodeToken } from "@/core/jwt";

import { CopyValue } from "./copy-value";
import { colourParts } from "./encoded-token";
import { type BuiltToken, TokenBuilder } from "./token-builder";
import { DecodedParts } from "./token-parts";

/** The inspector's two modes, by their value in the address (`?mode=build`). */
export type InspectorMode = "read" | "build";

/**
 * Read a JSON Web Token, or build one: decoded as it is typed, in the browser alone, so a live token pasted here is
 * sent nowhere and no signature is checked. A token built goes to Read, with the public key that signed it when the
 * builder made a key pair. The mode is kept in the address, without a request, so a reload stays on it.
 */
export function TokenInspector({ issuer, initialMode }: { issuer: string; initialMode: InspectorMode }) {
  const [mode, setMode] = useState<InspectorMode>(initialMode);
  const [value, setValue] = useState("");
  const [publicKey, setPublicKey] = useState<JsonWebKey | null>(null);
  const deferred = useDeferredValue(value);
  const now = useNow();
  const decoded = useMemo(() => (now === null ? null : decodeToken(deferred, now)), [deferred, now]);
  const highlight = useRef<HTMLPreElement>(null);
  const id = useId();

  const show = (next: InspectorMode) => {
    setMode(next);
    const url = new URL(window.location.href);
    if (next === "build") url.searchParams.set("mode", "build");
    else url.searchParams.delete("mode");
    window.history.replaceState(window.history.state, "", url);
  };
  const built = ({ token, publicKey: key }: BuiltToken) => {
    setValue(token);
    setPublicKey(key);
    show("read");
  };

  return (
    <>
      <div className="cl-segmented cl-mode" role="group" aria-label="Mode">
        <button type="button" aria-pressed={mode === "read"} onClick={() => show("read")}>
          Read a token
        </button>
        <button type="button" aria-pressed={mode === "build"} onClick={() => show("build")}>
          Build a token
        </button>
      </div>
      <div hidden={mode !== "read"}>
        <div className="cl-columns">
          <Card
            title="Token"
            footer={
              <>
                <Button
                  disabled={value === ""}
                  onClick={() => {
                    setValue("");
                    setPublicKey(null);
                  }}
                >
                  Clear
                </Button>
                <CopyValue value={value.trim()} label="Copy the token" disabled={value === ""} />
              </>
            }
          >
            <div className="cl-token-input">
              <pre ref={highlight} aria-hidden="true" className="cl-token-layer cl-token-colours">
                {colourParts(value).map((run, index) => (
                  <span key={index} className={run.className}>
                    {run.text}
                  </span>
                ))}
                {/* A final newline needs a line under it, as the textarea gives it one. */}
                {value.endsWith("\n") || value === "" ? " " : null}
              </pre>
              <textarea
                id={id}
                aria-label="Encoded token"
                aria-describedby={`${id}-status`}
                aria-invalid={decoded?.kind === "invalid" && value.trim() !== "" ? true : undefined}
                className="cl-token-layer cl-token-typed"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value);
                  setPublicKey(null);
                }}
                onScroll={(event) => {
                  if (highlight.current !== null) highlight.current.scrollTop = event.currentTarget.scrollTop;
                }}
                placeholder="eyJhbGciOi…"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
              />
            </div>
          </Card>
          <div id={`${id}-status`} aria-live="polite" className="cl-stack">
            {decoded === null || deferred.trim() === "" ? (
              <Card>
                <EmptyState title="Nothing to read yet">
                  Paste a token: its header and its claims show here, each with what it means.
                </EmptyState>
              </Card>
            ) : decoded.kind === "invalid" ? (
              <Notice tone="danger" title="This is not a JWT">
                {decoded.reason}
              </Notice>
            ) : (
              <DecodedParts decoded={decoded} />
            )}
            {publicKey === null ? null : (
              <Card
                title="Public key (JWK)"
                description="The key pair made in this page signed the token: check its signature with this."
                footer={<CopyValue value={JSON.stringify(publicKey)} label="Copy the public key" />}
              >
                <pre className="cl-code cl-key-code">{JSON.stringify(publicKey, null, 2)}</pre>
              </Card>
            )}
          </div>
        </div>
      </div>
      <div hidden={mode !== "build"}>
        <TokenBuilder issuer={issuer} onBuilt={built} />
      </div>
    </>
  );
}

/** The time, to ten seconds, in the browser; null while the server renders, which has no business with it. */
function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 10_000) * 10_000,
    () => null,
  );
}

function subscribe(onChange: () => void): () => void {
  const timer = setInterval(onChange, 10_000);

  return () => clearInterval(timer);
}
