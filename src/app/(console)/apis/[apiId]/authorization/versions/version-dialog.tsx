"use client";

import { useId, useState } from "react";

import { ModelText } from "@/components/app/model-text";
import { Button, Modal } from "@/components/clavia";

/**
 * One version of the model, opened from its row: the model as the operator writes it (or as the engine keeps it, in
 * JSON, where it cannot be written), to read and copy. Nothing here changes which version is in force.
 */
export function VersionButton({ id, text, inForce }: { id: string; text: string; inForce: boolean }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button size="sm" aria-label={`Show version ${id}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Show
      </Button>
      <Modal open={open} onDismiss={() => setOpen(false)} labelledBy={titleId} className="cl-modal-wide">
        <VersionContent titleId={titleId} id={id} text={text} inForce={inForce} onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}

/** The dialog's content, apart so it renders on its own in tests. */
export function VersionContent({
  titleId,
  id,
  text,
  inForce,
  onClose,
}: {
  titleId: string;
  id: string;
  text: string;
  inForce: boolean;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("copied");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          Version {id}
        </h2>
        <p className="cl-dialog-intro">
          {inForce
            ? "The version in force: the API's questions are answered with it."
            : "An earlier version, kept by the decision engine. Saving its text in the Model view puts it in force again."}
        </p>
      </div>
      <div className="cl-dialog-body">
        <ModelText text={text} labelledBy={titleId} />
        <span role="status" className="cl-sr-only">
          {copied === "failed" ? "The clipboard is not available here: select the model and copy it." : ""}
        </span>
      </div>
      <div className="cl-dialog-foot">
        <span />
        <div className="cl-dialog-actions">
          <Button onClick={copy}>{copied === "copied" ? "Copied" : "Copy the model"}</Button>
          <Button onClick={onClose} data-autofocus>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
