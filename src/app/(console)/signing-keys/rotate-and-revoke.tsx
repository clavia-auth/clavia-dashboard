"use client";

import { ShieldAlertIcon } from "lucide-react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { Button } from "@/components/ui/button";

import { rotateAndRevokeSigningKey } from "./actions";

/**
 * For a key that may be compromised: a fresh key signs, and the active and next keys are revoked at once. It breaks
 * every token they signed, so the dialog says what stops working, and where, and asks for a word to be typed.
 */
export function RotateAndRevoke() {
  return (
    <ConfirmAction
      trigger={
        <Button variant="destructive">
          <ShieldAlertIcon aria-hidden /> Rotate and revoke
        </Button>
      }
      title="Rotate and revoke the signing key?"
      description={
        <>
          A fresh key signs every token from now on. The current key and the next key are revoked: they leave the key
          set at once, and every JWT access token they signed stops working at Clavia straight away, and at relying
          parties within an hour, once their copy of the key set expires. The next key is replaced too, since whatever
          exposed the current key may have exposed it. People stay signed in: their sessions carry on, and their next
          tokens are signed by the new key. To sign someone out as well, end their sessions from their page.
          <span className="mt-2 block">
            <strong className="font-medium text-foreground">You will be asked to sign in again</strong> if Clavia&apos;s
            Management API issues JWT access tokens: your own dashboard token was signed by the current key, so it is
            revoked with the others. If signing in fails at first, wait a few seconds and try once more.
          </span>
        </>
      }
      confirm="Rotate and revoke"
      destructive
      typeToConfirm="revoke"
      action={rotateAndRevokeSigningKey}
    />
  );
}
