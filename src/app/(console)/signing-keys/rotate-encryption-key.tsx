"use client";

import { RefreshCwIcon } from "lucide-react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { RelativeTime } from "@/components/app/relative-time";
import { Button } from "@/components/ui/button";

import { rotateEncryptionKey } from "./actions";

/**
 * Promotes the next encryption key, after saying what happens to the one it replaces, and that the signing keys are
 * not touched. With no key at all, the rotation makes the first one.
 */
export function RotateEncryptionKey({ next }: { next: { kid: string; createdAt: string } | null }) {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline">
          <RefreshCwIcon aria-hidden /> Rotate encryption key
        </Button>
      }
      title="Rotate the encryption key?"
      description={
        <>
          {next === null ? (
            <>There is no next key, so a fresh key takes over at once, and a next key is made.</>
          ) : (
            <>
              The next key, <code className="font-mono text-xs">{next.kid.slice(0, 8)}…</code>, published{" "}
              <RelativeTime value={next.createdAt} />, is the one clients encrypt to from now on, and a new next key is
              made.
            </>
          )}{" "}
          The current key leaves the key set at once and still decrypts for its grace period (a week by default), so a
          request a client encrypted to the key set it had cached is still read. The signing keys are not touched.
        </>
      }
      confirm="Rotate encryption key"
      action={rotateEncryptionKey}
    />
  );
}
