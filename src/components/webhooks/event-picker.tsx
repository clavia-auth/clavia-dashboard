"use client";

import { useState } from "react";

import { useStartOver } from "@/components/app/use-start-over";
import { describeEvent } from "@/components/audit/describe";
import { Switch } from "@/components/clavia";

import { ALL_EVENTS, PICKER_SECTIONS } from "./events";

/**
 * Which audit events a webhook hears: every one (a switch, on by its own), or the types ticked, grouped as the audit
 * log groups them, configuration and security first and the traffic after, its volume said. It posts `all_events`
 * when every event is chosen, and each type under `events` otherwise. The ticks are kept while every event is chosen,
 * so switching back finds them as they were; `version` starts them again from Clavia's copy when that changes.
 */
export function EventPicker({
  defaultValue = [],
  version = "",
  error,
  disabled,
}: {
  defaultValue?: readonly string[];
  version?: string;
  error?: string;
  disabled?: boolean;
}) {
  const [all, setAll] = useState(defaultValue.includes(ALL_EVENTS));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set(defaultValue));
  useStartOver(version, () => {
    setAll(defaultValue.includes(ALL_EVENTS));
    setChosen(new Set(defaultValue));
  });
  const toggle = (type: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(type);
    else next.delete(type);
    setChosen(next);
  };

  return (
    <div className="cl-event-picker">
      <Switch
        name="all_events"
        label="Every event"
        help="Includes event types added later, and every token issued: by far the most volume."
        checked={all}
        onChange={setAll}
        disabled={disabled}
      />
      {all ? null : (
        <fieldset className="cl-options" disabled={disabled}>
          <legend className="cl-field-label">Events</legend>
          {PICKER_SECTIONS.map((section) => (
            <div key={section.title} className="cl-event-section">
              <span className="cl-overline">{section.title}</span>
              {section.description !== undefined ? <span className="cl-field-help">{section.description}</span> : null}
              {section.groups.map((group) => (
                <fieldset key={group.group} className="cl-options">
                  <legend className="cl-event-group">{group.group}</legend>
                  <div className="cl-checks">
                    {group.types.map((type) => (
                      <label key={type}>
                        <input
                          type="checkbox"
                          name="events"
                          value={type}
                          checked={chosen.has(type)}
                          onChange={(event) => toggle(type, event.target.checked)}
                        />
                        <span>
                          {describeEvent(type).label}
                          <span className="cl-sub cl-mono">{type}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          ))}
        </fieldset>
      )}
      {error !== undefined ? <span className="cl-field-error">{error}</span> : null}
    </div>
  );
}
