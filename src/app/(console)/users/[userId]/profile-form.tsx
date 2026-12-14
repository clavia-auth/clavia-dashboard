"use client";

import { Info } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";

import { useActionFeedback } from "@/components/app/use-action-feedback";
import { Button, Card, Field, Notice, Switch } from "@/components/clavia";
import type { User } from "@/core/management/schemas";
import { fieldError, IDLE } from "@/server/action-state";

import { setPassword, updateProfile } from "../actions";
import { PASSWORD_HELP, PASSWORD_LENGTH } from "@/core/users";

/**
 * The account's address and profile claims: what userinfo releases to applications. The address carries its
 * Confirmed switch beside it, with an ⓘ that says what confirming means. The picture's address shows the picture.
 */
export function ProfileForm({ user, editable }: { user: User; editable: boolean }) {
  const [state, action, pending] = useActionState(updateProfile.bind(null, user.id), IDLE);
  useActionFeedback(state);
  const emailId = useId();
  const [explained, setExplained] = useState(false);

  return (
    <form action={action}>
      <Card
        title="Profile"
        description={
          <>
            What applications receive when they ask for the <code className="cl-word">profile</code> and{" "}
            <code className="cl-word">email</code> scopes.
          </>
        }
        footer={
          editable ? (
            <Button type="submit" variant="primary" disabled={pending} aria-busy={pending}>
              Save profile
            </Button>
          ) : undefined
        }
      >
        {!editable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:users</code>, which changing this needs.
          </Notice>
        ) : null}
        <fieldset disabled={!editable || pending} className="cl-form cl-fieldset">
          <div className="cl-field">
            <label htmlFor={emailId} className="cl-field-label">
              Email
            </label>
            <div className="cl-inline">
              <input
                id={emailId}
                name="email"
                type="email"
                required
                className="cl-input cl-grow"
                defaultValue={user.email}
                aria-describedby={`${emailId}-note`}
                aria-invalid={fieldError(state, "email") !== undefined ? true : undefined}
              />
              <Switch label="Confirmed" name="email_verified" defaultChecked={user.email_verified} />
              <button
                type="button"
                className="cl-info"
                aria-label="What Confirmed means"
                aria-expanded={explained}
                aria-controls={`${emailId}-confirmed`}
                onClick={() => setExplained(!explained)}
              >
                <Info size={16} aria-hidden="true" />
              </button>
            </div>
            {explained ? (
              <span id={`${emailId}-confirmed`} className="cl-field-help">
                Confirmed: applications are told the address belongs to this person. Turn it on only if you know it
                does: some applications let a confirmed address sign in or link accounts.
              </span>
            ) : null}
            <span id={`${emailId}-note`} className={fieldError(state, "email") ? "cl-field-error" : "cl-field-help"}>
              {fieldError(state, "email") ??
                "Changing the address turns Confirmed off until they follow the link we send."}
            </span>
          </div>
          <div className="cl-row">
            <Field label="Given name" optional error={fieldError(state, "given_name")}>
              <input name="given_name" className="cl-input" defaultValue={user.given_name ?? ""} />
            </Field>
            <Field label="Family name" optional error={fieldError(state, "family_name")}>
              <input name="family_name" className="cl-input" defaultValue={user.family_name ?? ""} />
            </Field>
          </div>
          <Field label="Name" optional help="The name applications show." error={fieldError(state, "name")}>
            <input name="name" className="cl-input" defaultValue={user.name ?? ""} />
          </Field>
          <div className="cl-row">
            <Field label="Nickname" optional error={fieldError(state, "nickname")}>
              <input name="nickname" className="cl-input" defaultValue={user.nickname ?? ""} />
            </Field>
            <Field label="Language" optional help="A language tag, such as fr-FR." error={fieldError(state, "locale")}>
              <input name="locale" className="cl-input cl-input-mono" defaultValue={user.locale ?? ""} />
            </Field>
          </div>
          <PictureField user={user} error={fieldError(state, "picture")} />
        </fieldset>
      </Card>
    </form>
  );
}

/** The picture's address, and the picture itself, square, as applications usually crop it. */
function PictureField({ user, error }: { user: User; error: string | undefined }) {
  const [url, setUrl] = useState(user.picture ?? "");
  const [failed, setFailed] = useState<string | null>(null);
  const shown = url.startsWith("https://") && failed !== url;
  const initials = (user.name ?? user.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

  return (
    <div className="cl-inline">
      <span className="cl-picture" aria-hidden="true">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- any https host the operator names
          <img src={url} alt="" onError={() => setFailed(url)} />
        ) : (
          initials
        )}
      </span>
      <div className="cl-grow">
        <Field
          label="Picture"
          optional
          help="An https address. Shown square, as applications usually crop it."
          error={error}
        >
          <input
            name="picture"
            type="url"
            className="cl-input cl-input-mono"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </Field>
      </div>
    </div>
  );
}

/** A new password, for an account in a pool. Never shown, never sent back, never emailed. */
export function PasswordForm({ userId, hasPassword }: { userId: string; hasPassword: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(setPassword.bind(null, userId), IDLE);
  useActionFeedback(state, () => form.current?.reset());

  return (
    <form ref={form} action={action}>
      <Card
        title={hasPassword ? "Password" : "Set a password"}
        description={
          hasPassword
            ? "Replace their password. Tell them the new one another way: it is not emailed. Sending a reset link from More is usually better."
            : "This account signs in another way. A password lets it use the sign-in form too."
        }
        footer={
          <Button type="submit" disabled={pending} aria-busy={pending}>
            Set password
          </Button>
        }
      >
        <Field label="New password" help={PASSWORD_HELP} error={fieldError(state, "password")}>
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_LENGTH.min}
            required
            className="cl-input cl-narrow"
          />
        </Field>
      </Card>
    </form>
  );
}
