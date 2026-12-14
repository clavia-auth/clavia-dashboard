"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A file to upload, chosen with a button that says what to choose ("Choose a logo…") beside the name of the file
 * chosen, or "No file chosen". The control is the browser's own `<input type="file">`, hidden from sight only: it
 * keeps the focus, the keyboard and its role for assistive technology, is labelled by the button's words (or by
 * `aria-label`) and described by the name chosen, and is sent with its form under `name`. The button is its label,
 * so a click opens the browser's picker, and it shows the focus ring when the input has the focus; it is hidden from
 * assistive technology, which hears the input instead.
 */
export function FilePicker({
  label,
  id,
  name,
  accept,
  disabled,
  className,
  onChange,
  "aria-label": ariaLabel,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  /** What the button says: a verb and what to choose, ending with "…" ("Choose a logo…"). */
  label: string;
  id?: string;
  name?: string;
  accept?: string;
  disabled?: boolean;
  className?: string;
  onChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const generated = useId();
  const inputId = id ?? generated;
  const buttonId = `${inputId}-button`;
  const chosenId = `${inputId}-chosen`;
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  // A form reset empties the input without a change event (React resets a form after its action): follow it.
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const forget = () => setChosen(null);
    form.addEventListener("reset", forget);

    return () => form.removeEventListener("reset", forget);
  }, []);

  return (
    <span className={["cl-file-picker", className].filter(Boolean).join(" ")}>
      <input
        ref={input}
        id={inputId}
        type="file"
        className="cl-file-input"
        name={name}
        accept={accept}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel === undefined ? buttonId : undefined}
        aria-describedby={[chosenId, describedBy].filter(Boolean).join(" ")}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          onChange?.(event);
          // Read after the handler, which may have emptied the input to refuse the file.
          setChosen(input.current?.files?.[0]?.name ?? null);
        }}
      />
      <label
        id={buttonId}
        htmlFor={inputId}
        className="cl-btn cl-btn-secondary cl-btn-sm cl-file-button"
        aria-hidden="true"
      >
        {label}
      </label>
      <span id={chosenId} className={chosen === null ? "cl-file-chosen cl-muted" : "cl-file-chosen"}>
        {chosen ?? "No file chosen"}
      </span>
    </span>
  );
}
