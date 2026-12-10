"use client";

import { EyeIcon, EyeOffIcon, TriangleAlertIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/app/copy-button";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

import { EncodedToken } from "./encoded-token";

/**
 * The compact token, kept on the server until the operator asks for it (`reveal`), and forgotten again on Hide.
 * It is a live credential: what it can do is said beside it.
 */
export function RevealToken({ reveal }: { reveal: () => Promise<string> }) {
  const [token, setToken] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (token === null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-muted-foreground">
          The token is kept on the server. Reveal it to copy it into a tool of your own; anyone holding it can act as
          you on the Management API until it expires.
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              try {
                setToken(await reveal());
              } catch {
                toast.error("The token could not be read. Reload the page and try again.");
              }
            })
          }
        >
          {pending ? <Spinner /> : <EyeIcon aria-hidden />}
          Reveal token
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg border bg-muted/50 p-3">
        <EncodedToken token={token} />
      </div>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <TriangleAlertIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-foreground" />
        Anyone holding this token can act as you on the Management API until it expires. Paste it only where you would
        type your password.
      </p>
      <div className="flex items-center gap-2">
        <CopyButton value={token} label="Copy the token" />
        <Button type="button" variant="ghost" size="sm" onClick={() => setToken(null)}>
          <EyeOffIcon aria-hidden />
          Hide
        </Button>
      </div>
    </div>
  );
}
