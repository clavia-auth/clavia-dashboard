"use client";

import { KeyRoundIcon } from "lucide-react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { Button } from "@/components/ui/button";

import { prepareNextEncryptionKey } from "./actions";

/** Publishes a next encryption key for a server that has none, so clients may encrypt to it ahead of a rotation. */
export function PrepareNextEncryptionKey() {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" size="sm">
          <KeyRoundIcon aria-hidden /> Prepare next encryption key
        </Button>
      }
      title="Prepare a next encryption key?"
      description="A new key is published in the key set from now on, and clients may encrypt to it. The next rotation makes it the active one."
      confirm="Prepare next encryption key"
      action={prepareNextEncryptionKey}
    />
  );
}
