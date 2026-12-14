"use client";

import { useId, useState } from "react";

import { ConsequenceAction } from "@/components/app/consequence-action";
import type { UserAccess } from "@/core/management/schemas";

import { setUserAccess } from "../../../client-grant-actions";
import { accessSwitch } from "./words";

const CHOICES: readonly { value: UserAccess; label: string; help: string }[] = [
  {
    value: "all",
    label: "Every application",
    help: "Any application a person signs in to may ask for a token for this API.",
  },
  {
    value: "granted",
    label: "Only granted applications",
    help: "Only the applications below, and only for the permissions you tick.",
  },
];

/**
 * Which applications may act for people on the API: every one, or only those holding a user grant. Choosing the other
 * asks first, both ways, and says what happens: admitting only granted applications refuses the others and revokes
 * their tokens there; admitting every application lifts the limit the grants set. The choice changes only once Clavia
 * has saved it.
 */
export function UserAccessChoice({
  resourceServerId,
  name,
  access,
  jwt,
  losing,
  editable,
}: {
  resourceServerId: string;
  name: string;
  access: UserAccess;
  jwt: boolean;
  /** The applications acting for people here with no user grant: what admitting only granted ones refuses. */
  losing: readonly string[];
  editable: boolean;
}) {
  const id = useId();
  const [asking, setAsking] = useState<UserAccess | null>(null);
  const words = accessSwitch(asking ?? access, { name, jwt }, losing);

  return (
    <>
      <fieldset className="cl-options" disabled={!editable}>
        <legend className="cl-sr-only">Applications that may act for people</legend>
        {CHOICES.map((choice) => (
          <label key={choice.value} className="cl-option">
            <input
              type="radio"
              name={`${id}-access`}
              value={choice.value}
              checked={access === choice.value}
              aria-describedby={`${id}-${choice.value}`}
              onChange={() => setAsking(choice.value)}
            />
            <span className="cl-toggle-text">
              <span className="cl-field-label">{choice.label}</span>
              <span id={`${id}-${choice.value}`} className="cl-field-help">
                {choice.help}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <ConsequenceAction
        open={asking !== null}
        onClose={() => setAsking(null)}
        title={words.title}
        steps={[...words.steps]}
        stops={words.stops}
        keeps={words.keeps}
        requirement="Needs update:resource_servers: you hold it."
        confirmLabel={words.confirmLabel}
        action={() => setUserAccess(resourceServerId, asking ?? access)}
      >
        {words.intro}
      </ConsequenceAction>
    </>
  );
}
