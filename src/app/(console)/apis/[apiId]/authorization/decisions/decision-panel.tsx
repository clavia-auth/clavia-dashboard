"use client";

import { useActionState, useState, useTransition } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Identifier, Notice } from "@/components/clavia";
import { type ActionState, fieldError, IDLE } from "@/server/action-state";

import { type Trial, tryDecision } from "../actions";
import { answerSentence, shortUlid } from "../words";

/**
 * One question asked of the API's store, as the API's own clients ask it, and the answer they would get: a notice, the
 * kind of denial (said here whatever the API tells its clients), and the version of the model that answered.
 */
export function DecisionPanel({
  apiId,
  subjectTypes,
  relations,
  lookUpPeople,
}: {
  apiId: string;
  subjectTypes: readonly string[];
  /** The API's own types, each with its relations, in the model's order. */
  relations: readonly { type: string; relations: readonly string[] }[];
  /** Whether a person can be named by their address. */
  lookUpPeople: boolean;
}) {
  const [trial, action, pending] = useActionState<Trial, FormData>(tryDecision.bind(null, apiId), IDLE);
  const [, startTransition] = useTransition();
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };
  const state: ActionState = trial.status === "answered" ? IDLE : trial;
  useActionFeedback(state.status === "success" ? IDLE : state);
  const [subjectType, setSubjectType] = useState(subjectTypes[0] ?? "user");
  const [resourceType, setResourceType] = useState(relations[0]?.type ?? "");
  const actions = relations.find((entry) => entry.type === resourceType)?.relations ?? [];

  return (
    <div className="cl-columns">
      <form onSubmit={submit}>
        <Card
          title="Question"
          description="Ask the model as the API would. Clavia checks the subject and adds what it knows of them, as for a real question. Nothing is saved or recorded."
          footer={
            <Button variant="primary" type="submit" disabled={pending || relations.length === 0} aria-busy={pending}>
              Ask
            </Button>
          }
        >
          <fieldset className="cl-fieldset" disabled={pending}>
            <div className="cl-form">
              <div className="cl-row">
                <Field label="Who">
                  <select
                    className="cl-select"
                    name="subject_type"
                    value={subjectType}
                    onChange={(event) => setSubjectType(event.target.value)}
                  >
                    {subjectTypes.map((type) => (
                      <option key={type} value={type}>
                        {type === "user" ? "A person" : "An application"}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={subjectType === "user" ? (lookUpPeople ? "Email or ID" : "ID") : "Client ID"}
                  error={fieldError(state, "subject")}
                >
                  <input
                    className="cl-input"
                    name="subject"
                    required
                    placeholder={
                      subjectType === "user" ? (lookUpPeople ? "ada@example.com" : "The sub of their tokens") : ""
                    }
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                  />
                </Field>
              </div>
              <div className="cl-row">
                <Field label="Type" error={fieldError(state, "resource/type")}>
                  <select
                    className="cl-select"
                    name="resource_type"
                    value={resourceType}
                    onChange={(event) => setResourceType(event.target.value)}
                  >
                    {relations.map((entry) => (
                      <option key={entry.type} value={entry.type}>
                        {entry.type}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Object" error={fieldError(state, "resource/id") ?? fieldError(state, "resource")}>
                  <input
                    className="cl-input cl-input-mono"
                    name="resource"
                    required
                    placeholder={resourceType === "" ? "Its id" : `The ${resourceType}'s id`}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                  />
                </Field>
              </div>
              <Field
                label="Relation"
                help={actions.length === 0 ? "The type has no relation to ask about." : undefined}
                error={fieldError(state, "action")}
              >
                <select key={resourceType} className="cl-select" name="action" defaultValue={actions[0]}>
                  {actions.map((relation) => (
                    <option key={relation} value={relation}>
                      {relation}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Context"
                optional
                help="JSON, for conditions, as the API would send it. Clavia adds its own facts under clavia, which is not yours to send."
                error={fieldError(state, "context")}
              >
                <textarea
                  className="cl-textarea"
                  name="context"
                  rows={2}
                  placeholder='{"network": "office"}'
                  spellCheck={false}
                />
              </Field>
            </div>
          </fieldset>
        </Card>
      </form>
      <AnswerCard trial={trial} />
    </div>
  );
}

/** The answer to the last question: a notice, the kind of denial, and the version of the model that answered. */
export function AnswerCard({ trial }: { trial: Trial }) {
  return (
    <Card title="Answer">
      <div aria-live="polite" className="cl-stack">
        {trial.status === "answered" ? (
          <>
            <Notice tone={trial.decision ? "ok" : "danger"} title={trial.decision ? "Permitted" : "Denied"}>
              {answerSentence(trial)}
            </Notice>
            <dl className="cl-facts">
              {trial.decision ? null : (
                <>
                  <dt>Reason</dt>
                  <dd>
                    {trial.reason === null ? (
                      <span className="cl-muted">None given</span>
                    ) : (
                      <code className="cl-word">{trial.reason}</code>
                    )}
                  </dd>
                </>
              )}
              <dt>Model in force</dt>
              <dd>
                {trial.modelId === null ? (
                  <span className="cl-muted">Not known</span>
                ) : (
                  <Identifier value={trial.modelId} shown={shortUlid(trial.modelId)} name="the model's version" />
                )}
              </dd>
            </dl>
          </>
        ) : (
          <p className="cl-text cl-muted">
            The answer the API&apos;s applications would get shows here, with why a denial is one.
          </p>
        )}
      </div>
    </Card>
  );
}
