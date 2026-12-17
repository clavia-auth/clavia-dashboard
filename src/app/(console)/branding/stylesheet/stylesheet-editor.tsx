"use client";

import { useId, useState, useTransition } from "react";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { ModelEditor } from "@/components/app/model-editor";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Button, Card, Notice } from "@/components/clavia";
import { IDLE } from "@/server/action-state";

import { removeStylesheet, saveStylesheet, type StylesheetState } from "../actions";

/** Where the classes and custom properties a stylesheet may rely on are listed: a public contract of Clavia's. */
export const STYLESHEET_GUIDE = "https://clavia-auth.github.io/clavia/guides/branding.html";

/**
 * The tenant's stylesheet, in the code editor. Saved, it comes back as Clavia keeps it (written out from its parse),
 * which the editor then shows; refused, each fault is listed, and marked on its line where Clavia names one.
 */
export function StylesheetEditor({
  css,
  version,
  editable,
}: {
  css: string | null;
  /** What Clavia names the kept stylesheet by: a new one starts the editor over from it. */
  version: string;
  editable: boolean;
}) {
  const id = useId();
  const [draft, setDraft] = useState(css ?? "");
  useStartOver(version, () => setDraft(css ?? ""));
  const [state, setState] = useState<StylesheetState>(IDLE);
  const [pending, startTransition] = useTransition();
  useActionFeedback(state);
  const problems = state.status === "error" ? (state.problems ?? []) : [];
  const changed = draft !== (css ?? "");

  return (
    <Card
      title="Stylesheet"
      description="Rules of your own, applied after Clavia's and your look's. Clavia keeps it as its parse writes it out, never as typed."
      footer={
        editable ? (
          <>
            {css !== null ? (
              <ConsequenceButton
                label="Remove the stylesheet…"
                variant="quiet"
                title="Remove your stylesheet?"
                confirmLabel="Remove the stylesheet"
                action={removeStylesheet}
              >
                Your pages go back to Clavia&apos;s rules and your look, from their next load.
              </ConsequenceButton>
            ) : null}
            <Button
              variant="primary"
              disabled={!changed || pending}
              aria-busy={pending}
              onClick={() => startTransition(async () => setState(await saveStylesheet(draft)))}
            >
              Save stylesheet
            </Button>
          </>
        ) : undefined
      }
    >
      {!editable ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:branding</code>, which changing the stylesheet needs.
        </Notice>
      ) : null}
      <Notice title="Held to an allowlist">
        No at-rule but <code className="cl-word">@media</code>, <code className="cl-word">@supports</code> and{" "}
        <code className="cl-word">@keyframes</code>; no function that loads anything; no escape, no{" "}
        <code className="cl-word">!important</code>; 32 KiB at most. Rely only on the classes and custom properties{" "}
        <a href={STYLESHEET_GUIDE} target="_blank" rel="noreferrer">
          the Branding guide
        </a>{" "}
        lists. A page where a person decides (a consent, a device&apos;s approval) or that carries a notice is served
        without it.
      </Notice>
      <ModelEditor
        plain
        value={draft}
        onChange={setDraft}
        problems={problems}
        label="Stylesheet"
        describedBy={problems.length > 0 ? `${id}-problems` : undefined}
        invalid={problems.length > 0}
        readOnly={!editable || pending}
      />
      {problems.length > 0 ? (
        <ul id={`${id}-problems`} className="cl-field-error" aria-label="What Clavia refused">
          {problems.map((problem, index) => (
            <li key={index}>{problem.line === null ? problem.message : `Line ${problem.line}: ${problem.message}`}</li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
