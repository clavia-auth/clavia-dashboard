"use client";

import { useId, useState } from "react";

import { Modal } from "./dialog";
import { canConfirm } from "./rules";
import { StatusChip } from "./status";

type ConsequenceDialogProps = {
  open: boolean;
  title: React.ReactNode;
  children?: React.ReactNode;
  irreversible?: boolean;
  stepsLabel?: string;
  steps?: React.ReactNode[];
  stops?: React.ReactNode;
  keeps?: React.ReactNode;
  requirement?: React.ReactNode;
  confirmWord?: string;
  confirmLabel: string;
  cancelLabel?: string;
  footnote?: React.ReactNode;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * A confirmation that says what happens, what stops and what keeps working, and whether it can be undone. One
 * dialog, three weights chosen by what the action does: contained (the intro alone); breaks something live but can
 * be undone (`steps`, `stops`, `keeps`); cannot be undone (`irreversible`, and the thing's name as `confirmWord`).
 * Cancel has the focus; the confirm button is the action's own words ("Delete user"), never "OK".
 */
export function ConsequenceDialog({ open, pending, onCancel, ...content }: ConsequenceDialogProps) {
  const titleId = useId();
  // The content mounts with each opening, so a word typed last time is gone.
  return (
    <Modal open={open} onDismiss={pending ? undefined : onCancel} labelledBy={titleId}>
      <ConsequenceContent titleId={titleId} pending={pending} onCancel={onCancel} {...content} />
    </Modal>
  );
}

function ConsequenceContent({
  titleId,
  title,
  children,
  irreversible,
  stepsLabel = "What happens",
  steps,
  stops,
  keeps,
  requirement,
  confirmWord,
  confirmLabel,
  cancelLabel = "Cancel",
  footnote = "Recorded in the audit log under your name.",
  pending,
  onConfirm,
  onCancel,
}: {
  titleId: string;
  title: React.ReactNode;
  children?: React.ReactNode;
  irreversible?: boolean;
  stepsLabel?: string;
  steps?: React.ReactNode[];
  stops?: React.ReactNode;
  keeps?: React.ReactNode;
  requirement?: React.ReactNode;
  confirmWord?: string;
  confirmLabel: string;
  cancelLabel?: string;
  footnote?: React.ReactNode;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const wordId = useId();
  const [typed, setTyped] = useState("");
  const ready = canConfirm(confirmWord, typed) && !pending;

  return (
    <div className="cl-dialog">
      <div className="cl-dialog-head">
        {irreversible ? <StatusChip state="irreversible" /> : null}
        <h2 id={titleId} className="cl-dialog-title">
          {title}
        </h2>
        {children ? <p className="cl-dialog-intro">{children}</p> : null}
      </div>
      <div className="cl-dialog-body">
        {steps && steps.length > 0 ? (
          <div className="cl-dialog-steps">
            <span className="cl-overline">{stepsLabel}</span>
            <ol className="cl-steps">
              {steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>
        ) : null}
        {stops || keeps ? (
          <div className="cl-effects">
            {stops ? (
              <div className="cl-effect cl-effect-stops">
                <strong>Stops working</strong>
                {stops}
              </div>
            ) : null}
            {keeps ? (
              <div className="cl-effect cl-effect-keeps">
                <strong>Keeps working</strong>
                {keeps}
              </div>
            ) : null}
          </div>
        ) : null}
        {requirement ? <div className="cl-requirement">{requirement}</div> : null}
        {confirmWord ? (
          <div className="cl-field">
            <label htmlFor={wordId} className="cl-field-label">
              Type <span className="cl-word">{confirmWord}</span> to confirm
            </label>
            <input
              id={wordId}
              className="cl-input cl-input-mono"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
          </div>
        ) : null}
      </div>
      <div className="cl-dialog-foot">
        <span>{footnote}</span>
        <div className="cl-dialog-actions">
          <button
            type="button"
            className="cl-btn cl-btn-secondary"
            data-autofocus
            onClick={onCancel}
            disabled={pending}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={irreversible ? "cl-btn cl-btn-danger" : "cl-btn cl-btn-primary"}
            disabled={!ready}
            aria-busy={pending}
            onClick={ready ? onConfirm : undefined}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
