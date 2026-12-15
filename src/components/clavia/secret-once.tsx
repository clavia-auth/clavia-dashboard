"use client";

import { useEffect, useId, useState } from "react";

import { Modal } from "./dialog";
import { maskSecret } from "./rules";
import { Verbatim } from "./verbatim";

/**
 * A secret handed out once: masked until asked, copied in one click, and closed only once the operator says it is
 * stored. `children` says what to do with it and what to do if it is lost; `facts` are what goes with it (a client
 * ID, a base URL). Escape does not close it.
 */
export function SecretOnce({
  title,
  secret,
  children = "This is the only time it is shown.",
  confirmLabel = "I have stored it somewhere safe",
  doneLabel = "Done",
  onDone,
}: {
  title: React.ReactNode;
  secret: string;
  children?: React.ReactNode;
  confirmLabel?: string;
  doneLabel?: string;
  onDone?: () => void;
}) {
  const [shown, setShown] = useState(false);
  const [stored, setStored] = useState(false);
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  const storedId = useId();

  useEffect(() => {
    if (copied === "idle") return;
    const timer = setTimeout(() => setCopied("idle"), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="cl-secret">
      <span className="cl-secret-title">{title}</span>
      <div className="cl-secret-row">
        <span className="cl-secret-value">
          <Verbatim value={shown ? secret : maskSecret(secret)} />
        </span>
        <button type="button" className="cl-btn cl-btn-secondary" aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? "Hide" : "Show"}
        </button>
        <button type="button" className="cl-btn cl-btn-secondary" onClick={copy}>
          {copied === "copied" ? "Copied" : "Copy"}
        </button>
      </div>
      <span role="status" className="cl-sr-only">
        {copied === "failed" ? "The clipboard is not available here: select the secret and copy it." : ""}
      </span>
      <span className="cl-secret-note">{children}</span>
      <label htmlFor={storedId} className="cl-secret-confirm">
        <input id={storedId} type="checkbox" checked={stored} onChange={(event) => setStored(event.target.checked)} />
        {confirmLabel}
      </label>
      <button type="button" className="cl-btn cl-btn-primary" disabled={!stored} onClick={stored ? onDone : undefined}>
        {doneLabel}
      </button>
    </div>
  );
}

/**
 * SecretOnce in a modal, with what goes with the secret above it. It has no close button and ignores Escape: the
 * only way out is Done, once the operator has ticked that it is stored.
 */
export function SecretOnceDialog({
  open,
  title,
  intro,
  facts,
  secretTitle,
  ...secret
}: Omit<Parameters<typeof SecretOnce>[0], "title"> & {
  open: boolean;
  title: React.ReactNode;
  intro?: React.ReactNode;
  facts?: React.ReactNode;
  secretTitle: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <Modal open={open} labelledBy={titleId}>
      <div className="cl-dialog">
        <div className="cl-dialog-head">
          <h2 id={titleId} className="cl-dialog-title">
            {title}
          </h2>
          {intro ? <p className="cl-dialog-intro">{intro}</p> : null}
        </div>
        <div className="cl-dialog-body">
          {facts ?? null}
          <SecretOnce title={secretTitle} {...secret} />
        </div>
      </div>
    </Modal>
  );
}
