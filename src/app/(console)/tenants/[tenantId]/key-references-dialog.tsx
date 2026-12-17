"use client";

import { useActionState, useId, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Field, Modal, Notice } from "@/components/clavia";
import type { KeyReferences } from "@/core/management/schemas";
import { type KeyKindDescription, type KeyUsage, referenceFields, USAGE_LABELS } from "@/core/tenant-keys";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

/** The first refusal Clavia or the form pointed under a field: a retired list's is at its entry (`signing/retired/2`). */
function refusalUnder(state: ActionState, name: string): string | undefined {
  if (state.status !== "error") return undefined;
  const key = Object.keys(state.fields).find((field) => field === name || field.startsWith(`${name}/`));

  return key === undefined ? undefined : state.fields[key];
}

/**
 * Name, or change, a kind's references at the provider: for each of its usages (the SAML pair has two) the active key,
 * an optional next one, and the retired ones still published, a line each. The first time, it says there is no way
 * back, and asks for that to be acknowledged.
 */
export function KeyReferencesDialog({
  kind,
  tenantName,
  current,
  moving,
  action,
}: {
  kind: KeyKindDescription;
  tenantName: string;
  current: Partial<Record<KeyUsage, KeyReferences | null>>;
  moving: boolean;
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();

  return (
    <>
      <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {moving ? "Name at the provider…" : "Change…"}
      </Button>
      <Modal open={open} onDismiss={() => setOpen(false)} labelledBy={titleId}>
        <ReferencesForm
          titleId={titleId}
          kind={kind}
          tenantName={tenantName}
          current={current}
          moving={moving}
          action={action}
          onClose={() => setOpen(false)}
        />
      </Modal>
    </>
  );
}

/** The dialog's form, mounted with each opening, so it starts from what Clavia holds. */
function ReferencesForm({
  titleId,
  kind,
  tenantName,
  current,
  moving,
  action: save,
  onClose,
}: {
  titleId: string;
  kind: KeyKindDescription;
  tenantName: string;
  current: Partial<Record<KeyUsage, KeyReferences | null>>;
  moving: boolean;
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(save, IDLE);
  useActionFeedback(state, onClose);
  // Controlled, so a refusal keeps what was typed: React resets an uncontrolled form once its action is done.
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      kind.usages.flatMap((usage) =>
        Object.entries(referenceFields(current[usage] ?? null)).map(([part, value]) => [`${usage}/${part}`, value]),
      ),
    ),
  );
  const field = (name: string) => ({
    name,
    value: values[name] ?? "",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValues((before) => ({ ...before, [name]: event.target.value })),
  });

  return (
    <form action={action} className="cl-dialog">
      <div className="cl-dialog-head">
        <h2 id={titleId} className="cl-dialog-title">
          {moving ? `Keep ${tenantName}'s ${kind.noun} at the provider` : `${kind.label} at the provider`}
        </h2>
        <p className="cl-dialog-intro">
          Each reference names one key version at this instance&apos;s provider, never an alias. Clavia checks each new
          one there before saving it, and a key belongs to one tenant only.
        </p>
      </div>
      <div className="cl-dialog-body">
        {kind.usages.map((usage) => (
          <fieldset key={usage} className="cl-form cl-fieldset" disabled={pending}>
            {kind.usages.length > 1 ? <legend className="cl-strong">{USAGE_LABELS[usage]}</legend> : null}
            <Field label="Active key" error={fieldError(state, `${usage}/active`)}>
              <input
                className="cl-input cl-input-mono"
                required
                maxLength={512}
                autoComplete="off"
                spellCheck={false}
                {...field(`${usage}/active`)}
              />
            </Field>
            <Field
              label="Next key"
              optional
              help="Published beside the active one, so relying parties have it before it signs."
              error={fieldError(state, `${usage}/next`)}
            >
              <input
                className="cl-input cl-input-mono"
                maxLength={512}
                autoComplete="off"
                spellCheck={false}
                {...field(`${usage}/next`)}
              />
            </Field>
            <Field
              label="Retired keys"
              optional
              help="Still published until what they signed expires: one reference a line, ten at most."
              error={refusalUnder(state, `${usage}/retired`)}
            >
              <textarea
                className="cl-textarea cl-input-mono"
                rows={3}
                spellCheck={false}
                {...field(`${usage}/retired`)}
              />
            </Field>
          </fieldset>
        ))}
        {moving ? (
          <Notice tone="danger" title="There is no way back">
            From then on {tenantName}&apos;s {kind.noun} are the provider&apos;s: its own keys of this kind stop being
            published at once, with no grace, and cannot be brought back. Tokens they signed fail where they are checked
            against its key set.
          </Notice>
        ) : null}
        {moving ? (
          <label className="cl-option">
            <input type="checkbox" name="acknowledged" required disabled={pending} />
            <span>I understand that its own {kind.noun} stop being used, for good.</span>
          </label>
        ) : null}
        {fieldError(state, "acknowledged") !== undefined ? (
          <span className="cl-field-error">{fieldError(state, "acknowledged")}</span>
        ) : null}
      </div>
      <div className="cl-dialog-foot">
        <span>Recorded in the audit log under your name, never a reference.</span>
        <div className="cl-dialog-actions">
          <Button onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button variant={moving ? "danger" : "primary"} type="submit" disabled={pending} aria-busy={pending}>
            {moving ? "Move to the provider" : "Save references"}
          </Button>
        </div>
      </div>
    </form>
  );
}
