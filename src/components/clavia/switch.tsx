"use client";

import { useId, useState } from "react";

/**
 * A setting that is on or off, saved with its card. The label says what is true when it is on ("Require DPoP"),
 * the help what that changes. It never acts on its own: it is a checkbox of the card's form, sent as `name` when on.
 * Disabled only with the reason in its help.
 */
export function Switch({
  label,
  help,
  name,
  value = "on",
  checked,
  defaultChecked,
  disabled,
  onChange,
}: {
  label: React.ReactNode;
  help?: React.ReactNode;
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  const id = useId();
  const [own, setOwn] = useState(Boolean(defaultChecked));
  const on = checked ?? own;

  return (
    <div className="cl-toggle">
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="cl-switch"
        name={name}
        value={value}
        checked={on}
        disabled={disabled}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(event) => {
          setOwn(event.target.checked);
          onChange?.(event.target.checked);
        }}
      />
      <span className="cl-toggle-text">
        <label htmlFor={id} className="cl-field-label">
          {label}
        </label>
        {help ? (
          <span id={`${id}-help`} className="cl-field-help">
            {help}
          </span>
        ) : null}
      </span>
    </div>
  );
}
