"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/clavia";

/**
 * A button that copies `value`, named by what it copies (`label`, "Copy the token"), and says it did. The clipboard
 * may be refused (an insecure origin, a denied permission): it says that too, in place of the label.
 */
export function CopyValue({ value, label, disabled }: { value: string; label: string; disabled?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Button
      variant="secondary"
      disabled={disabled}
      aria-label={state === "idle" ? label : undefined}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setState("copied");
        } catch {
          setState("failed");
        }
      }}
    >
      {state === "copied" ? "Copied" : state === "failed" ? "Cannot copy here" : "Copy"}
    </Button>
  );
}
