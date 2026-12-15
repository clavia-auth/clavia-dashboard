"use client";

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";

import { ModelEditor } from "@/components/app/model-editor";
import { useActionFeedback } from "@/components/app/use-action-feedback";
import { useStartOver } from "@/components/app/use-start-over";
import { Button, Card, Field, Notice, Switch } from "@/components/clavia";
import { type ModelProblem, problemsSentence } from "@/core/authorization/model-language";
import { fieldError, IDLE } from "@/server/action-state";

import { checkModel, type ModelSave, saveAuthorization } from "./actions";

/** How long typing pauses before the model is checked. */
const CHECK_AFTER = 400;

/**
 * The API's model, written in OpenFGA's modelling language, who asks for its decisions, and whether a denial says why.
 * Saving puts the model in force (and switches authorization on): a model that differs from the one in force becomes a
 * new version, and the relationships in the store stay. The model is checked as it is typed, by OpenFGA's own grammar
 * on the server, and a problem is shown on the line it points at.
 */
export function AuthorizationForm({
  apiId,
  apiName,
  version,
  enabled,
  model,
  unwritable,
  speaking,
  denialReasons,
  clients,
  editable,
}: {
  apiId: string;
  apiName: string;
  /**
   * The model in force, by id: a saved model replaces what the editor holds. Only the draft starts over for it, never
   * the form: the save's own outcome comes back in the same render as the refreshed page, and a remounted form would
   * forget it, so the operator would never be told the save went through.
   */
  version: string;
  enabled: boolean;
  model: string;
  /** The model in force could not be written in the language: it is shown as JSON in the Versions view. */
  unwritable: boolean;
  speaking: readonly string[];
  denialReasons: boolean;
  /** The first-party machine clients, or null where the operator cannot list applications. */
  clients: readonly { id: string; name: string }[] | null;
  editable: boolean;
}) {
  const [state, action, pending] = useActionState<ModelSave, FormData>(saveAuthorization.bind(null, apiId), IDLE);
  const [, startTransition] = useTransition();
  useActionFeedback(state);
  const [text, setText] = useState(model);
  // What the check last answered, and for which text: the problems stay on screen until the next answer.
  const [checked, setChecked] = useState<{ text: string; problems: readonly ModelProblem[] }>({
    text: model,
    problems: [],
  });
  const [sent, setSent] = useState<string | null>(null);
  useStartOver(version, () => {
    setText(model);
    setChecked({ text: model, problems: [] });
    setSent(null);
  });

  const asked = useRef(0);
  useEffect(() => {
    if (!editable || text === checked.text) return;
    const ticket = ++asked.current;
    const timer = setTimeout(() => {
      checkModel(text)
        .then((problems) => {
          if (ticket === asked.current) setChecked({ text, problems });
        })
        // A check that does not answer is no verdict: saving checks again.
        .catch(() => {});
    }, CHECK_AFTER);

    return () => clearTimeout(timer);
  }, [text, checked.text, editable]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSent(text);
    startTransition(() => action(data));
  };

  // A refusal of the save holds only while the text is the one sent; the check's own answer is newer.
  const saved = state.status === "error" && text === sent ? state : null;
  const problems = checked.problems.length > 0 ? checked.problems : (saved?.problems ?? []);
  const modelError = problemsSentence(checked.problems) ?? (saved === null ? undefined : fieldError(saved, "model"));
  const ids = { help: useId(), error: useId() };
  const known = new Set(clients?.map((client) => client.id));
  const options =
    clients === null
      ? null
      : [
          ...clients.map((client) => ({ id: client.id, name: client.name, note: client.id })),
          ...speaking
            .filter((id) => !known.has(id))
            .map((id) => ({ id, name: id, note: "No longer a first-party machine client." })),
        ];

  return (
    <form onSubmit={submit}>
      <Card
        title="Model"
        description={`Who may do what to the resources of ${apiName}, in OpenFGA's language. Saving writes a new version and puts it in force.`}
        footer={
          editable ? (
            <Button variant="primary" type="submit" disabled={pending} aria-busy={pending}>
              {enabled ? "Save and put in force" : "Save and switch on"}
            </Button>
          ) : undefined
        }
      >
        <>
          {!editable ? (
            <Notice title="Read only">
              Your roles do not grant <code className="cl-word">update:resource_servers</code>, so you can read this
              model but not change it, switch it off or delete its store.
            </Notice>
          ) : null}
          {unwritable ? (
            <Notice tone="attention" title="The model in force cannot be written in OpenFGA's language">
              The Versions view shows it as the decision engine keeps it. Saving here writes a new version.
            </Notice>
          ) : null}
          <div className="cl-field">
            <span className="cl-field-label" aria-hidden="true">
              Model
            </span>
            <input type="hidden" name="model" value={text} />
            <ModelEditor
              value={text}
              onChange={setText}
              problems={problems}
              label="Model, in OpenFGA's language"
              describedBy={modelError === undefined ? ids.help : `${ids.error} ${ids.help}`}
              invalid={modelError !== undefined}
              readOnly={!editable || pending}
            />
            {modelError !== undefined ? (
              <span id={ids.error} className="cl-field-error">
                {modelError}
              </span>
            ) : null}
            <span id={ids.help} className="cl-field-help">
              OpenFGA schema 1.1. Checked as you type; a refused model is not saved.{" "}
              <code className="cl-word">user</code>, <code className="cl-word">client</code>,{" "}
              <code className="cl-word">role</code> and <code className="cl-word">group</code> are Clavia&apos;s; a
              condition reads what Clavia knows of a person through a parameter{" "}
              <code className="cl-word">clavia: map&lt;any&gt;</code>. Tab indents; Escape then Tab leaves the editor.
            </span>
          </div>
          <fieldset className="cl-fieldset" disabled={!editable || pending}>
            <div className="cl-form">
              {options === null ? (
                <Field
                  label="Applications that ask for decisions"
                  help="Their client IDs, one per line: first-party machine applications, each speaking for this API alone. Your roles do not grant read:clients, so they cannot be listed here."
                  error={fieldError(state, "clients")}
                >
                  <textarea
                    className="cl-textarea cl-input-mono"
                    name="clients"
                    rows={3}
                    spellCheck={false}
                    autoCapitalize="off"
                    defaultValue={speaking.join("\n")}
                  />
                </Field>
              ) : (
                <fieldset className="cl-fieldset cl-options">
                  <legend className="cl-field-label">Applications that ask for decisions</legend>
                  {options.length === 0 ? (
                    <p className="cl-field-help">
                      No first-party machine application exists yet. Create one in Applications, then choose it here: it
                      asks for decisions with a token for the Authorization API.
                    </p>
                  ) : (
                    <div className="cl-checks">
                      {options.map((option) => (
                        <label key={option.id}>
                          <input
                            type="checkbox"
                            name="clients"
                            value={option.id}
                            defaultChecked={speaking.includes(option.id)}
                          />
                          <span>
                            {option.name}
                            <span className="cl-sub">{option.note}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                  {fieldError(state, "clients") !== undefined ? (
                    <span className="cl-field-error">{fieldError(state, "clients")}</span>
                  ) : null}
                </fieldset>
              )}
              <Switch
                name="denial_reasons"
                label="Say why a decision is a denial"
                help="Answers carry a reason, such as no_relation, never who would have granted it. Useful while building; it tells callers a little about the model."
                defaultChecked={denialReasons}
              />
            </div>
          </fieldset>
        </>
      </Card>
    </form>
  );
}
