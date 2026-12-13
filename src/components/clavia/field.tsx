"use client";

import { cloneElement, isValidElement, useId } from "react";

type ControlProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

/**
 * A labelled control with its help and, after a refusal, the reason in place of the help. The control is the one
 * child (`<input className="cl-input">`, `cl-textarea`, `cl-select`): Field gives it its id, describes it by the
 * help or the error, and marks it invalid with an error. Mark the optional fields, never the required ones.
 */
export function Field({
  label,
  help,
  error,
  optional,
  children,
}: {
  label: React.ReactNode;
  help?: React.ReactNode;
  error?: React.ReactNode;
  optional?: boolean;
  children: React.ReactElement<ControlProps>;
}) {
  const generated = useId();
  const id = (isValidElement(children) && children.props.id) || generated;
  const noteId = `${id}-note`;
  const note = error ?? help;
  const control = isValidElement(children)
    ? cloneElement(children, {
        id,
        "aria-describedby": note ? noteId : undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;

  return (
    <div className="cl-field">
      <label htmlFor={id} className="cl-field-label">
        {label}
        {optional ? <span className="cl-optional"> (optional)</span> : null}
      </label>
      {control}
      {note ? (
        <span id={noteId} className={error ? "cl-field-error" : "cl-field-help"}>
          {note}
        </span>
      ) : null}
    </div>
  );
}
