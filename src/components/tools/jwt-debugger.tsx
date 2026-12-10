"use client";

import { cn } from "cn";
import { BracesIcon, LockKeyholeIcon } from "lucide-react";
import { useDeferredValue, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { CopyButton } from "@/components/app/copy-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { decodeToken } from "@/core/jwt";

import { DecodedToken } from "./decoded-token";
import { colourParts } from "./encoded-token";
import { TokenBuilder } from "./token-builder";

/** The box both layers share, so the coloured text sits exactly under the typed one. */
const LAYER =
  "col-start-1 row-start-1 min-w-0 px-3 py-2.5 font-mono text-sm leading-relaxed md:text-sm whitespace-pre-wrap break-all";

/**
 * Paste a JWT, read it: decoded as it is typed, in the browser alone. The token is sent nowhere, so a live one
 * pasted here stays on this machine. Or build one below, with `issuer` as its default `iss`.
 */
export function JwtDebugger({ issuer }: { issuer: string }) {
  const [value, setValue] = useState("");
  const deferred = useDeferredValue(value);
  const now = useNow();
  const decoded = useMemo(() => (now === null ? null : decodeToken(deferred, now)), [deferred, now]);
  const highlight = useRef<HTMLPreElement>(null);
  const id = useId();
  const encoded = useRef<HTMLDivElement>(null);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div ref={encoded} className="flex min-w-0 scroll-mt-4 flex-col gap-6">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>
              <Label htmlFor={id}>Encoded token</Label>
            </CardTitle>
            <CardDescription>Decoded in your browser: the token is sent nowhere.</CardDescription>
            <CardAction className="flex items-center gap-1">
              {value === "" ? null : (
                <>
                  <CopyButton value={value.trim()} label="Copy the token" />
                  <Button type="button" variant="ghost" size="sm" onClick={() => setValue("")}>
                    Clear
                  </Button>
                </>
              )}
            </CardAction>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-[minmax(0,1fr)]">
              <pre
                ref={highlight}
                aria-hidden
                className={cn(LAYER, "pointer-events-none overflow-hidden rounded-lg border border-transparent")}
              >
                {colourParts(value).map((run, index) => (
                  <span key={index} className={run.className}>
                    {run.text}
                  </span>
                ))}
                {/* A final newline needs a line under it, as the textarea gives it one. */}
                {value.endsWith("\n") || value === "" ? " " : null}
              </pre>
              <Textarea
                id={id}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                onScroll={(event) => {
                  if (highlight.current !== null) highlight.current.scrollTop = event.currentTarget.scrollTop;
                }}
                placeholder="eyJhbGciOi…"
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                aria-describedby={`${id}-status`}
                aria-invalid={decoded?.kind === "invalid" && value.trim() !== "" ? true : undefined}
                className={cn(
                  LAYER,
                  "relative min-h-72 resize-y bg-transparent text-transparent caret-foreground placeholder:text-muted-foreground selection:bg-primary/20 selection:text-transparent dark:bg-transparent",
                )}
              />
            </div>
          </CardContent>
        </Card>
        <TokenBuilder
          issuer={issuer}
          onBuilt={(token) => {
            setValue(token);
            encoded.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
      </div>

      <div id={`${id}-status`} aria-live="polite" className="min-w-0">
        {decoded === null || deferred.trim() === "" ? (
          <Empty className="border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BracesIcon aria-hidden />
              </EmptyMedia>
              <EmptyTitle>Nothing to decode yet</EmptyTitle>
              <EmptyDescription>
                Paste a JWT on the left: its header, its payload and its signature show here.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : decoded.kind === "invalid" ? (
          <Alert variant="destructive">
            <LockKeyholeIcon aria-hidden />
            <AlertTitle>This is not a JWT</AlertTitle>
            <AlertDescription>{decoded.reason}</AlertDescription>
          </Alert>
        ) : (
          <DecodedToken decoded={decoded} />
        )}
      </div>
    </div>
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
