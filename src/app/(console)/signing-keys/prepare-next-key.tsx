"use client";

import { KeyRoundIcon } from "lucide-react";

import { ConfirmAction } from "@/components/app/confirm-action";
import { Button } from "@/components/ui/button";

import { prepareNextSigningKey } from "./actions";

/** Publishes a next key for a server that has none, so relying parties that pin keys can add it before it signs. */
export function PrepareNextKey() {
  return (
    <ConfirmAction
      trigger={
        <Button variant="outline" size="sm">
          <KeyRoundIcon aria-hidden /> Prepare next key
        </Button>
      }
      title="Prepare a next key?"
      description="A new key is published in the key set from now on, with its certificate, and signs nothing until the next rotation promotes it. Give it to relying parties that pin keys or certificates before you rotate."
      confirm="Prepare next key"
      action={prepareNextSigningKey}
    />
  );
}
