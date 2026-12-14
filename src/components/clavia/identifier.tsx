"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Verbatim } from "./verbatim";

/**
 * A value a machine reads (an ID, a URL, a key ID), in mono, with a button that copies it. `shown` is what is printed
 * when that is shorter than what is copied (a key ID's first and last characters, in a table); `name` is what the copy
 * button says it copies when no `label` is printed beside the value (a row's key, a fingerprint under its heading).
 */
export function Identifier({
  value,
  label,
  shown,
  name,
  copyable = true,
}: {
  value: string;
  label?: string;
  shown?: string;
  name?: string;
  copyable?: boolean;
}) {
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
      <span className="cl-id-value" title={shown !== undefined && shown !== value ? value : undefined}>
        <Verbatim value={shown ?? value} />
      </span>
      {copyable ? (
        <button
          type="button"
          className="cl-copy"
          aria-label={copied === "copied" ? "Copied" : `Copy ${name ?? label ?? "the value"}`}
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
