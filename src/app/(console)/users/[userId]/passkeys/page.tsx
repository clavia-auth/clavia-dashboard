import type { Metadata } from "next";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { removePasskey, resetMfa } from "../../actions";
import { userById } from "../data";
import { callName, day } from "../words";
import { secondFactor } from "./second-factor";

export const metadata: Metadata = { title: "Passkeys" };

/**
 * The person's passkeys, removed one at a time by an operator who sees what they remove; then their authenticator
 * app and recovery codes, which the Management API resets together (`DELETE /users/{id}/mfa`), passkeys kept.
 */
export default async function UserPasskeysPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  const { userId } = await params;
  const [user, passkeys] = await Promise.all([userById(userId), find(api.users.passkeys(userId))]);
  const name = callName(user);
  const canUpdate = operator.can("update:users");
  const factor = secondFactor(user);
  const lastWayIn = passkeys.length === 1 && !user.has_password;

  return (
    <>
      <Card
        title="Passkeys"
        description={`What ${name} can sign in with instead of a password. Remove one only when its device is lost; people add passkeys themselves, from their account page.`}
        flush
      >
        {passkeys.length === 0 ? (
          <EmptyState title="No passkeys">
            {`${name} has not added one. They can, from their account page, the next time they sign in.`}
          </EmptyState>
        ) : (
          <>
            {!canUpdate ? (
              <div className="cl-card-notice">
                <Notice title="Read only">
                  Your roles do not grant <code className="cl-word">update:users</code>, which removing a passkey needs.
                </Notice>
              </div>
            ) : null}
            <div className="cl-table-wrap">
              <table className="cl-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Kept</th>
                    <th scope="col">Added</th>
                    <th scope="col">Last used</th>
                    {canUpdate ? (
                      <th scope="col">
                        <span className="cl-sr-only">Actions</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {passkeys.map((passkey) => (
                    <tr key={passkey.id}>
                      <td className="cl-strong">{passkey.name}</td>
                      <td>
                        <Badge>{passkey.synced ? "Synced" : "This device only"}</Badge>
                      </td>
                      <td>{day(passkey.created_at)}</td>
                      <td>
                        {passkey.last_used_at === null ? (
                          <span className="cl-muted">Never</span>
                        ) : (
                          <RelativeTime value={passkey.last_used_at} />
                        )}
                      </td>
                      {canUpdate ? (
                        <td className="cl-row-actions">
                          <ConsequenceButton
                            label="Remove…"
                            accessibleName={`Remove passkey ${passkey.name}`}
                            title={`Remove ${name}'s passkey “${passkey.name}”?`}
                            steps={[
                              `“${passkey.name}” no longer signs ${name} in, nor answers a second step.`,
                              ...(lastWayIn
                                ? [
                                    `It is their only passkey and the account has no password: unless an account elsewhere is linked, they need an invitation to choose a password to get in again.`,
                                  ]
                                : []),
                            ]}
                            stops={`Signing in with “${passkey.name}”.`}
                            keeps={
                              passkeys.length > 1
                                ? "Their other passkeys, their password and their authenticator app."
                                : "Their password and their authenticator app, if they have them."
                            }
                            requirement="Needs update:users: you hold it."
                            confirmLabel="Remove the passkey"
                            action={removePasskey.bind(null, userId, passkey.id)}
                          >
                            For a device that is lost. They can add a new passkey from their account page.
                          </ConsequenceButton>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
      <Card
        title="Authenticator app and recovery codes"
        description={`Recovery codes are how ${name} gets in when their second factor is lost. The Management API does not count them.`}
        footer={
          canUpdate && factor.resettable ? (
            <ConsequenceButton
              label="Reset two-factor…"
              title={`Reset ${name}'s two-factor?`}
              stops="Their authenticator app and every recovery code."
              keeps="Their passkeys and their password."
              requirement="Needs update:users: you hold it."
              confirmLabel="Reset two-factor"
              action={resetMfa.bind(null, userId)}
            >
              For someone who lost both their device and their recovery codes. Check who is asking before you do this:
              it is a way into the account.
            </ConsequenceButton>
          ) : null
        }
      >
        {!canUpdate && factor.resettable ? (
          <Notice title="Read only">
            Your roles do not grant <code className="cl-word">update:users</code>, which resetting two-factor needs.
          </Notice>
        ) : null}
        <dl className="cl-facts">
          <dt>Two-factor</dt>
          <dd>{user.mfa_enrolled ? "On" : "Off"}</dd>
          <dt>Authenticator app</dt>
          <dd>
            {factor.app}
            {factor.note !== null ? <span className="cl-sub">{factor.note}</span> : null}
          </dd>
        </dl>
      </Card>
    </>
  );
}
