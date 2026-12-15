"use client";

import { useId, useState, useTransition } from "react";

import { Badge, Button, Card, ConsequenceDialog, Field, Modal, Notice } from "@/components/clavia";
import type { ApplicationClaimMapping, ClaimMapping } from "@/core/management/schemas";
import {
  CLAIM_DESTINATIONS,
  type ClaimDraft,
  type ClaimsPreview,
  DESTINATION_LABELS,
  draftOf,
  droppedNames,
  keptClaims,
  mappingsOf,
  MAX_MAPPINGS,
  PROFILE_FIELDS,
  SOURCE_KINDS,
  sourceLabel,
  type SourceKind,
} from "@/core/claims/claims";
import { type ActionState, IDLE, wasReloaded } from "@/server/action-state";

import { ChangedMeanwhileNotice } from "./changed-meanwhile-notice";
import { useActionFeedback } from "./use-action-feedback";
import { useKeptDraft } from "./use-kept-draft";
import { useStartOver } from "./use-start-over";

type Row = ClaimDraft & { key: number };

const draftsOf = (rows: readonly Row[]): ClaimDraft[] =>
  rows.map((row) => ({ name: row.name, kind: row.kind, detail: row.detail, value: row.value, in: row.in }));

const rowsOf = (drafts: readonly ClaimDraft[]): Row[] => drafts.map((draft, key) => ({ ...draft, key }));

/** The rows over a newer copy of the claims, after a save refused because they changed meanwhile (`keptClaims`). */
const keptRows = (base: Row[], mine: Row[], theirs: Row[]): Row[] =>
  rowsOf(keptClaims(draftsOf(base), draftsOf(mine), draftsOf(theirs)));

const NEW_CLAIM: ClaimDraft = { name: "", kind: "app_metadata", detail: "", value: "", in: CLAIM_DESTINATIONS };

/**
 * The custom claims of an application (or an API), as a table: each claim's name, where its value comes from, and,
 * for an application, where it goes. A claim is added or changed in a dialog, removed from its row, and the table is
 * saved whole with the card's button; saving one that takes a claim away is confirmed first, since whoever reads the
 * tokens stops getting it. Clavia holds each claim to its rules and says which one it refuses, under its row. When it
 * refuses a save because the claims changed meanwhile, the table shows them as they are now with the operator's
 * changes kept, claim by claim (issue 256).
 */
export function ClaimsTable({
  application,
  name,
  mappings,
  editable,
  description,
  save,
  preview,
  previewUnavailable,
}: {
  /** An application's claims say where they go; an API's are for its access tokens. */
  application: boolean;
  /** What the claims are of, for the sentences: the application's or the API's name. */
  name: string;
  mappings: readonly (ClaimMapping | ApplicationClaimMapping)[];
  editable: boolean;
  description: string;
  save: (drafts: ClaimDraft[]) => Promise<ActionState>;
  /** Null where the operator cannot look people up. */
  preview: ((search: string, drafts: ClaimDraft[]) => Promise<ClaimsPreview>) | null;
  previewUnavailable?: React.ReactNode;
}) {
  const [editing, setEditing] = useState<{ key: number | null; draft: ClaimDraft } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [state, setState] = useState<ActionState>(IDLE);
  const [saving, startSaving] = useTransition();
  useActionFeedback(state, () => setConfirming(false));
  // What Clavia holds changed (this save, or another's): the table starts again from it, the outcome kept, unless the
  // save was refused because the claims changed meanwhile, when the operator's changes are kept over it.
  const {
    draft: rows,
    setDraft: setRows,
    discard,
  } = useKeptDraft(rowsOf(mappings.map(draftOf)), state, saving, keptRows);
  // The dialog edits a row as the table had it: it closes when Clavia's copy changes.
  useStartOver(JSON.stringify(mappings), () => setEditing(null));

  const drafts = (): ClaimDraft[] => draftsOf(rows);
  const saved = mappings.map(draftOf);
  const changed = JSON.stringify(drafts()) !== JSON.stringify(saved);
  const dropped = droppedNames(saved, drafts());
  const fields = state.status === "error" ? state.fields : {};
  const rowErrors = Object.keys(fields).some((key) => key.startsWith("claims/"));
  const send = () => startSaving(async () => setState(await save(drafts())));
  const tokens = application ? "ID tokens and userinfo answers" : "access tokens and introspection answers";

  return (
    <>
      <Card
        title="Custom claims"
        description={description}
        footer={
          editable ? (
            <>
              <Button
                className="cl-foot-start"
                disabled={rows.length >= MAX_MAPPINGS || saving}
                onClick={() => setEditing({ key: null, draft: NEW_CLAIM })}
                aria-haspopup="dialog"
              >
                Add a claim…
              </Button>
              <Button
                variant="quiet"
                disabled={!changed || saving}
                onClick={() => {
                  setState(IDLE);
                  discard();
                }}
              >
                Discard
              </Button>
              <Button
                variant="primary"
                disabled={!changed || saving}
                aria-busy={saving}
                onClick={() => (dropped.length > 0 ? setConfirming(true) : send())}
              >
                Save claims
              </Button>
            </>
          ) : null
        }
        flush
      >
        {!editable ? (
          <div className="cl-card-notice">
            <Notice title="Read only">
              Your roles do not grant{" "}
              <code className="cl-word">{application ? "update:clients" : "update:resource_servers"}</code>, which
              changing the claims needs.
            </Notice>
          </div>
        ) : null}
        {changed && wasReloaded(state) ? (
          <div className="cl-card-notice">
            <ChangedMeanwhileNotice state={state} />
          </div>
        ) : null}
        {fields.claims !== undefined && !rowErrors ? (
          <div className="cl-card-notice">
            <Notice tone="danger" title="Not saved">
              {fields.claims}
            </Notice>
          </div>
        ) : null}
        {rows.length === 0 ? (
          <p className="cl-card-notice cl-text cl-muted">
            {`No custom claims: its ${tokens} carry the standard claims and nothing else.${editable ? " Add one to carry something about the person." : ""}`}
          </p>
        ) : (
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">Claim</th>
                  <th scope="col">Comes from</th>
                  <th scope="col">Value</th>
                  {application ? <th scope="col">Goes in</th> : null}
                  {editable ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => {
                  const error = fields[`claims/${index}`];
                  const label = row.name.trim() === "" ? `claim ${index + 1}` : row.name;

                  return (
                    <tr key={row.key}>
                      <td>
                        <span className="cl-mono cl-strong">{row.name}</span>
                        {error !== undefined ? (
                          <span role="alert" className="cl-field-error cl-sub">
                            {error}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        {sourceLabel(row.kind, application)}
                        {row.kind === "profile" || row.kind === "app_metadata" ? (
                          <span className="cl-sub cl-mono">{row.detail}</span>
                        ) : null}
                      </td>
                      <td>
                        {row.kind === "constant" ? (
                          <span className="cl-mono cl-break">{row.value}</span>
                        ) : (
                          <span className="cl-muted">The person&apos;s, at each token</span>
                        )}
                      </td>
                      {application ? (
                        <td>
                          <span className="cl-badges">
                            {row.in.map((destination) => (
                              <Badge key={destination}>{DESTINATION_LABELS[destination]}</Badge>
                            ))}
                          </span>
                        </td>
                      ) : null}
                      {editable ? (
                        <td className="cl-row-actions">
                          <Button
                            size="sm"
                            aria-label={`Edit ${label}`}
                            aria-haspopup="dialog"
                            disabled={saving}
                            onClick={() => setEditing({ key: row.key, draft: row })}
                          >
                            Edit…
                          </Button>{" "}
                          <Button
                            size="sm"
                            variant="quiet"
                            aria-label={`Remove ${label}`}
                            disabled={saving}
                            onClick={() => {
                              setState(IDLE);
                              setRows((current) => current.filter((candidate) => candidate.key !== row.key));
                            }}
                          >
                            Remove
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <ConsequenceDialog
          open={confirming}
          pending={saving}
          title={`Take ${dropped.join(", ")} out of ${name}'s tokens?`}
          steps={[
            `Its ${tokens} no longer carry ${dropped.join(", ")} from the next one issued.`,
            "Whatever reads them there gets nothing in their place: check nothing depends on them first.",
          ]}
          stops={`${dropped.join(", ")}, in new tokens.`}
          keeps="Tokens already issued, until they expire, and the other claims. Add the claim again to undo."
          requirement="Needs update:clients: you hold it."
          confirmLabel="Save claims"
          onConfirm={send}
          onCancel={() => setConfirming(false)}
        />
      </Card>
      {editing !== null ? (
        <ClaimDialog
          application={application}
          adding={editing.key === null}
          draft={editing.draft}
          onCancel={() => setEditing(null)}
          onDone={(draft) => {
            setState(IDLE);
            if (editing.key === null) {
              setRows((current) => [...current, { ...draft, key: Math.max(-1, ...current.map((row) => row.key)) + 1 }]);
            } else {
              setRows((current) => current.map((row) => (row.key === editing.key ? { ...draft, key: row.key } : row)));
            }
            setEditing(null);
          }}
        />
      ) : null}
      <PreviewCard
        application={application}
        preview={preview}
        unavailable={previewUnavailable}
        drafts={drafts}
        changed={changed}
      />
    </>
  );
}

/** One claim, added or changed: its name, where its value comes from, and where it goes. Nothing is saved here. */
function ClaimDialog({
  application,
  adding,
  draft: start,
  onCancel,
  onDone,
}: {
  application: boolean;
  adding: boolean;
  draft: ClaimDraft;
  onCancel: () => void;
  onDone: (draft: ClaimDraft) => void;
}) {
  const titleId = useId();
  const [draft, setDraft] = useState<ClaimDraft>(start);
  const [problem, setProblem] = useState<string | null>(null);
  const edit = (patch: Partial<ClaimDraft>) => {
    setProblem(null);
    setDraft((current) => ({ ...current, ...patch }));
  };

  return (
    <Modal open onDismiss={onCancel} labelledBy={titleId}>
      <form
        className="cl-dialog"
        onSubmit={(event) => {
          event.preventDefault();
          const checked = mappingsOf([draft], application);
          if (!checked.ok) {
            setProblem(checked.problems[0]?.message ?? "Finish the claim.");
            return;
          }
          onDone({ ...draft, name: draft.name.trim(), detail: draft.detail.trim() });
        }}
      >
        <div className="cl-dialog-head">
          <h2 id={titleId} className="cl-dialog-title">
            {adding ? "Add a claim" : `Edit ${start.name}`}
          </h2>
          <p className="cl-dialog-intro">
            Its value is worked out from the person&apos;s account each time a token is issued. A source with no value
            leaves the claim out, never null. Nothing is saved until you save the claims.
          </p>
        </div>
        <div className="cl-dialog-body">
          <Field label="Name" help="Not a registered or standard claim's name, nor one of Clavia's.">
            <input
              className="cl-input cl-input-mono"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="tenant"
              maxLength={255}
              value={draft.name}
              onChange={(event) => edit({ name: event.target.value })}
              data-autofocus
            />
          </Field>
          <Field label="Comes from">
            <select
              className="cl-select"
              value={draft.kind}
              onChange={(event) => {
                const kind = event.target.value as SourceKind;
                edit({ kind, detail: kind === "profile" ? "name" : "", value: "" });
              }}
            >
              {SOURCE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {sourceLabel(kind, application)}
                </option>
              ))}
            </select>
          </Field>
          {draft.kind === "profile" ? (
            <Field label="Profile field">
              <select
                className="cl-select"
                value={draft.detail}
                onChange={(event) => edit({ detail: event.target.value })}
              >
                {PROFILE_FIELDS.map((field) => (
                  <option key={field} value={field}>
                    {field}
                  </option>
                ))}
              </select>
            </Field>
          ) : draft.kind === "app_metadata" ? (
            <Field label="Key in the application metadata" help="A dot reads into an object: tenant.id.">
              <input
                className="cl-input cl-input-mono"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder="tenant.id"
                maxLength={330}
                value={draft.detail}
                onChange={(event) => edit({ detail: event.target.value })}
              />
            </Field>
          ) : draft.kind === "constant" ? (
            <Field label="Value, as JSON" help={'"gold", 3, true, or a list or an object. Never null.'}>
              <input
                className="cl-input cl-input-mono"
                type="text"
                autoComplete="off"
                spellCheck={false}
                placeholder={'"eu-west"'}
                maxLength={4096}
                value={draft.value}
                onChange={(event) => edit({ value: event.target.value })}
              />
            </Field>
          ) : null}
          {application ? (
            <fieldset className="cl-options">
              <legend className="cl-field-label">Goes in</legend>
              <div className="cl-checks">
                {CLAIM_DESTINATIONS.map((destination) => (
                  <label key={destination}>
                    <input
                      type="checkbox"
                      checked={draft.in.includes(destination)}
                      onChange={(event) =>
                        edit({
                          in: event.target.checked
                            ? CLAIM_DESTINATIONS.filter((each) => each === destination || draft.in.includes(each))
                            : draft.in.filter((each) => each !== destination),
                        })
                      }
                    />
                    {DESTINATION_LABELS[destination]}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {problem !== null ? (
            <p role="alert" className="cl-field-error">
              {problem}
            </p>
          ) : null}
        </div>
        <div className="cl-dialog-foot">
          <span>Saved with the other claims.</span>
          <div className="cl-dialog-actions">
            <Button onClick={onCancel}>Cancel</Button>
            <Button type="submit" variant="primary">
              {adding ? "Add the claim" : "Keep the change"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

/**
 * What one real person would get from the claims as they stand, before anything is saved: their account read now,
 * the claims worked out by Clavia's own rule. A preview: Clavia works them out again at each issuance.
 */
function PreviewCard({
  application,
  preview,
  unavailable,
  drafts,
  changed,
}: {
  application: boolean;
  preview: ((search: string, drafts: ClaimDraft[]) => Promise<ClaimsPreview>) | null;
  unavailable: React.ReactNode;
  drafts: () => ClaimDraft[];
  changed: boolean;
}) {
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<ClaimsPreview>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  return (
    <Card
      title="Preview with a real person"
      description={`The claims one person would get from the table above${changed ? ", as you have changed it" : ""}, worked out from their account as it is now, by the rule Clavia applies at each token. ${application ? "What an ID token and a userinfo answer would carry." : "What a JWT access token and introspection would carry; a machine token carries only fixed values."}`}
    >
      {preview === null ? (
        <Notice title="No one to look up">{unavailable}</Notice>
      ) : (
        <form
          className="cl-inline"
          onSubmit={(event) => {
            event.preventDefault();
            startTransition(async () => setResult(await preview(search, drafts())));
          }}
        >
          <div className="cl-grow">
            <Field label="Their address">
              <input
                className="cl-input"
                type="search"
                autoComplete="off"
                placeholder="grace@acme.example"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
          </div>
          <Button type="submit" disabled={pending || search.trim() === ""} aria-busy={pending} className="cl-at-foot">
            Preview
          </Button>
        </form>
      )}
      {result.status === "error" ? (
        <p role="alert" className="cl-field-error">
          {result.message}
        </p>
      ) : null}
      {result.status === "success" ? (
        <div className="cl-row" aria-live="polite">
          {result.sections.map((section) => (
            <div key={section.title} className="cl-field">
              <span className="cl-field-label">
                {section.title} <span className="cl-optional">for {result.person}</span>
              </span>
              {Object.keys(section.claims).length === 0 ? (
                <p className="cl-text cl-muted">No custom claim: every source is empty for them.</p>
              ) : (
                <pre className="cl-code">{JSON.stringify(section.claims, null, 2)}</pre>
              )}
            </div>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
