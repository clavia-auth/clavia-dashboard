"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Notice } from "@/components/clavia";
import { metadataText, parseMetadata } from "@/core/claims/claims";
import { metadataFromRows, metadataRows, type MetadataRow } from "@/core/metadata-fields";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

type Mode = "fields" | "json";

/** Metadata only operators write, as Clavia holds it: a JSON object, replaced whole. */
type Metadata = Record<string, unknown>;

/** What the card says, and where the metadata is sent. */
type MetadataContent = Readonly<{
  /** The form field, and the member Clavia points its refusals at: `app_metadata` for an account, `metadata`… */
  field: string;
  metadata: Metadata;
  title: string;
  description: string;
}>;

/**
 * What the operators keep about something: an account's tenant or plan (`app_metadata`), an organization's contract
 * (`metadata`). Held to the same rules (16 KiB, five levels) and replaced whole.
 *
 * Edited as key and value fields by default, or as JSON: switching carries what was typed across. A nested value is
 * shown in the fields and edited in JSON, so nothing is flattened.
 */
export function MetadataForm({
  action: save,
  version,
  editable,
  missing,
  ...content
}: MetadataContent & {
  /** A server action bound to whose metadata it is, reading the field named `field`. */
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  /**
   * The metadata Clavia holds, as text: saved metadata replaces what the fields hold. Only the fields are remounted
   * for it, never the form: the save's own outcome comes back in the same render as the refreshed page, and a
   * remounted form would forget it, so the operator would never be told the save went through.
   */
  version: string;
  editable: boolean;
  /** The scope the operator lacks, when that is why it cannot be changed. */
  missing: string | null;
}) {
  const [state, action, pending] = useActionState(save, IDLE);
  useActionFeedback(state);

  return (
    <form action={action}>
      <MetadataFields
        key={version}
        {...content}
        editable={editable}
        missing={missing}
        state={state}
        pending={pending}
      />
    </form>
  );
}

/** The card and what the operator types into it, started again from Clavia's copy whenever that changes. */
function MetadataFields({
  field,
  metadata,
  title,
  description,
  editable,
  missing,
  state,
  pending,
}: MetadataContent & {
  editable: boolean;
  missing: string | null;
  /** The last save's outcome, kept by the form across a remount of the fields. */
  state: ActionState;
  pending: boolean;
}) {
  const saved = metadataText(metadata);
  const [mode, setMode] = useState<Mode>("fields");
  const [rows, setRows] = useState<MetadataRow[]>(() => metadataRows(metadata));
  const [text, setText] = useState(saved);
  const [switchProblem, setSwitchProblem] = useState<string | null>(null);
  const jsonId = useId();

  const read = mode === "fields" ? metadataFromRows(rows) : null;
  const json = mode === "fields" ? (read?.ok ? metadataText(read.metadata) : null) : text;
  const valid = json !== null && parseMetadata(json) !== null;
  const unchanged = json !== null && valid && metadataText(parseMetadata(json) ?? {}) === saved;
  const refusals =
    state.status === "error"
      ? Object.entries(state.fields)
          .filter(([key]) => key.startsWith(`${field}/`))
          .map(([key, detail]) => `${key.split("/").slice(1).join(".")}: ${detail}`)
      : [];

  function show(next: Mode) {
    if (next === mode) return;
    if (next === "json") {
      const fields = metadataFromRows(rows);
      if (!fields.ok) {
        setSwitchProblem(`Row ${fields.row + 1}: ${fields.problem}`);
        return;
      }
      setText(metadataText(fields.metadata));
    } else {
      const object = parseMetadata(text);
      if (object === null) {
        setSwitchProblem("Not a JSON object yet: fix it here first.");
        return;
      }
      setRows(metadataRows(object));
    }
    setSwitchProblem(null);
    setMode(next);
  }

  function reset() {
    setRows(metadataRows(metadata));
    setText(saved);
    setSwitchProblem(null);
  }

  const update = (index: number, change: Partial<MetadataRow>) =>
    setRows((current) => current.map((row, at) => (at === index ? { ...row, ...change } : row)));

  return (
    <>
      <input type="hidden" name={field} value={json ?? ""} />
      <Card
        title={title}
        description={description}
        actions={
          <div role="group" aria-label="View" className="cl-segmented">
            <button type="button" aria-pressed={mode === "fields"} onClick={() => show("fields")}>
              Fields
            </button>
            <button type="button" aria-pressed={mode === "json"} onClick={() => show("json")}>
              JSON
            </button>
          </div>
        }
        footer={
          editable ? (
            <>
              <Button variant="quiet" disabled={unchanged || pending} onClick={reset}>
                Reset
              </Button>
              <Button type="submit" disabled={!valid || unchanged || pending} aria-busy={pending}>
                Save metadata
              </Button>
            </>
          ) : undefined
        }
      >
        {missing !== null ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">{missing}</code>, which changing this needs.
          </Notice>
        ) : null}
        {switchProblem !== null ? (
          <Notice tone="attention" title="Cannot switch views yet">
            {switchProblem}
          </Notice>
        ) : null}

        {mode === "fields" ? (
          <fieldset disabled={!editable || pending} className="cl-fieldset cl-kv">
            <legend className="cl-sr-only">Metadata, as keys and values</legend>
            {rows.length > 0 ? (
              <div className="cl-kv-row cl-kv-head" aria-hidden="true">
                <span>Key</span>
                <span>Value</span>
                <span />
              </div>
            ) : (
              <p className="cl-field-help">Nothing yet. Add a field, such as a tenant or a plan.</p>
            )}
            {rows.map((row, index) => {
              const invalid = read !== null && !read.ok && read.row === index;
              return (
                <div key={index} className="cl-kv-row" data-invalid={invalid}>
                  <input
                    className="cl-input cl-input-mono"
                    aria-label={`Key ${index + 1}`}
                    value={row.key}
                    onChange={(event) => update(index, { key: event.target.value })}
                    aria-invalid={invalid || undefined}
                    spellCheck={false}
                  />
                  <input
                    className={row.kind === "text" ? "cl-input" : "cl-input cl-input-mono"}
                    aria-label={`Value of ${row.key || `key ${index + 1}`}`}
                    value={row.value}
                    readOnly={row.kind === "nested"}
                    title={row.kind === "nested" ? "An object or a list: change it in the JSON view." : undefined}
                    onChange={(event) => update(index, { value: event.target.value })}
                    aria-invalid={invalid || undefined}
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    className="cl-btn cl-btn-quiet"
                    aria-label={`Remove ${row.key || `row ${index + 1}`}`}
                    onClick={() => setRows((current) => current.filter((_, at) => at !== index))}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <div className="cl-inline">
              <Button
                variant="quiet"
                size="sm"
                onClick={() => setRows((current) => [...current, { key: "", value: "", kind: "text" }])}
              >
                <Plus size={15} aria-hidden="true" />
                Add a field
              </Button>
              {read !== null && !read.ok ? (
                <span className="cl-field-error">
                  Row {read.row + 1}: {read.problem}
                </span>
              ) : rows.some((row) => row.kind === "nested") ? (
                <span className="cl-field-help">An object or a list is changed in the JSON view.</span>
              ) : null}
            </div>
          </fieldset>
        ) : (
          <div className="cl-field">
            <label htmlFor={jsonId} className="cl-field-label">
              JSON object
            </label>
            <textarea
              id={jsonId}
              className="cl-textarea"
              value={text}
              onChange={(event) => setText(event.target.value)}
              disabled={!editable || pending}
              rows={Math.min(16, Math.max(5, text.split("\n").length + 1))}
              spellCheck={false}
              aria-invalid={!valid || undefined}
              aria-describedby={`${jsonId}-help`}
            />
            <span id={`${jsonId}-help`} className={valid ? "cl-field-help" : "cl-field-error"}>
              {valid
                ? "At most 16 KiB and five levels deep; keys of letters, digits, _ and -."
                : "Not a JSON object yet."}
            </span>
          </div>
        )}
        {fieldError(state, field) !== undefined || refusals.length > 0 ? (
          <Notice tone="danger" title="Not saved">
            {fieldError(state, field)}
            {refusals.length > 0 ? <> {refusals.join("; ")}.</> : null}
          </Notice>
        ) : null}
      </Card>
    </>
  );
}
