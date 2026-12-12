"use client";

import { RefreshCwIcon } from "lucide-react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { RelativeTime } from "@/components/app/relative-time";
import { Button } from "@/components/ui/button";

import { rotateSigningKey } from "./actions";

/**
 * Promotes the next key, after saying what happens to the one it replaces. With no next key (a server upgraded
 * from a release without them), a fresh key takes over at once instead, and the dialog says so.
 */
export function RotateKey({ next }: { next: { kid: string; createdAt: string } | null }) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline">
          <RefreshCwIcon aria-hidden /> Rotate key
        </Button>
      }
      title="Rotate the signing key?"
      description={
        <>
          {next === null ? (
            <>
              There is no next key, so a fresh key signs every token from now on, and a next key is made. Relying
              parties that fetch the key set again on an unknown key pick it up straight away; those that pin keys do
              not have it yet.
            </>
          ) : (
            <>
              The next key, <code className="font-mono text-xs">{next.kid.slice(0, 8)}…</code>, published{" "}
              <RelativeTime value={next.createdAt} />, signs every token from now on, and a new next key is made.
            </>
          )}{" "}
          The current key stops signing at once, and stays published for a grace period of twice the longest token
          lifetime plus a day, so tokens it already signed keep verifying until they expire.
        </>
      }
      confirm="Rotate key"
      action={rotateSigningKey}
    />
  );
}
