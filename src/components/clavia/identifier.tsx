"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

/** A value a machine reads (an ID, a URL, a key ID), in mono, with a button that copies it. */
export function Identifier({ value, label, copyable = true }: { value: string; label?: string; copyable?: boolean }) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copied === "idle") return;
    const timer = setTimeout(() => setCopied("idle"), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <span className="cl-id">
      {label ? <span>{label}</span> : null}
      <span className="cl-id-value">{value}</span>
      {copyable ? (
        <button
          type="button"
          className="cl-copy"
          aria-label={copied === "copied" ? "Copied" : `Copy ${label ?? "the value"}`}
          onClick={copy}
        >
          {copied === "copied" ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
        </button>
      ) : null}
      <span role="status" className="cl-sr-only">
        {copied === "copied" ? "Copied" : copied === "failed" ? "The clipboard is not available here." : ""}
      </span>
    </span>
  );
}
