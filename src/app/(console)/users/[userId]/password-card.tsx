import { RelativeTime } from "@/components/app/relative-time";
import { Card, Notice } from "@/components/clavia";
import type { User } from "@/core/management/schemas";

import { PasswordActions } from "./password-actions";
import { callName, signInDescription } from "./words";

/**
 * How the person signs in, and the two ways to act on their password: the facts `User` gives (a password or not,
 * their passkeys and second factor), the last sign-in while a session is open (`lastSignIn`, streamed by the page as
 * the fact's `<dt>` and `<dd>`, or nothing), then in its foot the reset link (the More menu's dialog) and a new
 * password (a dialog of its own). A password says when it was set (`password_changed_at`), or only that it is set
 * when Clavia does not know: one set before Clavia 0.14 kept the date, unless its audit trail said when, and Clavia
 * 0.13 sends no such member at all, which the type does not allow for but the card must survive.
 * Without `update:users` no password can be set here, and a Notice says why; the link needs `create:user_tickets` and
 * an active account, as in the More menu. The page shows it only for an account whose password counts, one in a pool
 * (`takesPassword`).
 */
export function PasswordCard({
  user,
  canSetPassword,
  canSendLink,
  lastSignIn,
}: {
  user: User;
  canSetPassword: boolean;
  canSendLink: boolean;
  lastSignIn?: React.ReactNode;
}) {
  const linkable = canSendLink && user.is_active;
  const setAt = user.password_changed_at ?? null;

  return (
    <Card
      title="Password"
      description={signInDescription(user)}
      footer={
        canSetPassword || linkable ? (
          <PasswordActions
            userId={user.id}
            name={callName(user)}
            hasPassword={user.has_password}
            canSendLink={linkable}
            canSetPassword={canSetPassword}
          />
        ) : undefined
      }
    >
      {!canSetPassword ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:users</code>, which setting a password needs.
        </Notice>
      ) : null}
      <dl className="cl-facts">
        <dt>Password</dt>
        <dd>
          {!user.has_password ? (
            "None"
          ) : setAt !== null ? (
            <>
              Set <RelativeTime value={setAt} />
            </>
          ) : (
            "Set"
          )}
        </dd>
        {lastSignIn}
      </dl>
    </Card>
  );
}
