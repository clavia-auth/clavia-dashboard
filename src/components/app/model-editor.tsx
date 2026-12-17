"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import type { ModelProblem } from "@/core/authorization/model-language";

import type { ModelEditorHandle } from "./model-code-editor";

/**
 * A model in OpenFGA's modelling language, edited with line numbers and its tokens coloured. The editor (CodeMirror)
 * is loaded when this mounts, so only the page that edits a model carries it; until it is there, or if it cannot
 * load, a plain textarea holds the text, so the model can always be read and written.
 *
 * Controlled: `value` is the text, `onChange` hears every edit, and a `value` that changes from outside (the model in
 * force, after a save) replaces what the editor holds. `problems` are marked on their lines. With `plain`, the text is
 * not coloured as a model: the same editor for any text read line by line (a tenant's stylesheet).
 */
export function ModelEditor({
  id,
  value,
  onChange,
  problems,
  label,
  describedBy,
  invalid = false,
  readOnly = false,
  plain = false,
}: {
  id?: string;
  value: string;
  onChange: (text: string) => void;
  problems: readonly ModelProblem[];
  /** The accessible name, which says what the text is. */
  label: string;
  describedBy?: string;
  invalid?: boolean;
  readOnly?: boolean;
  plain?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<ModelEditorHandle | null>(null);
  const [loaded, setLoaded] = useState<"loading" | "ready" | "failed">("loading");
  const edited = useEffectEvent((text: string) => onChange(text));
  const current = useEffectEvent(() => ({ value, readOnly, describedBy, invalid }));

  useEffect(() => {
    let gone = false;
    import("./model-code-editor")
      .then(({ mountModelEditor }) => {
        if (gone || host.current === null) return;
        const now = current();
        editor.current = mountModelEditor(host.current, {
          doc: now.value,
          label,
          describedBy: now.describedBy,
          invalid: now.invalid,
          readOnly: now.readOnly,
          highlighted: !plain,
          onChange: (text) => edited(text),
        });
        setLoaded("ready");
      })
      .catch(() => {
        if (!gone) setLoaded("failed");
      });

    return () => {
      gone = true;
      editor.current?.destroy();
      editor.current = null;
    };
  }, [label, plain]);

  useEffect(() => editor.current?.replace(value), [value, loaded]);
  useEffect(() => editor.current?.setProblems(problems), [problems, loaded]);
  useEffect(() => editor.current?.setReadOnly(readOnly), [readOnly, loaded]);
  useEffect(() => editor.current?.setDescription(describedBy, invalid), [describedBy, invalid, loaded]);

  return (
    <div className="cl-code-editor" id={id} data-editor={loaded}>
      <div ref={host} className="cl-code-host" hidden={loaded !== "ready"} />
      {loaded !== "ready" ? (
        <textarea
          className="cl-textarea cl-code-textarea"
          aria-label={label}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          rows={Math.min(24, Math.max(12, value.split("\n").length + 1))}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          readOnly={readOnly}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}
    </div>
  );
}
