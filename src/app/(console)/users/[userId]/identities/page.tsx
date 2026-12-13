import type { Metadata } from "next";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { unlinkIdentity } from "../../actions";
import { userById } from "../data";
import { callName, day } from "../words";

export const metadata: Metadata = { title: "Linked accounts" };

/**
 * The person's accounts at other providers, keyed on the provider's identifier. Clavia refuses to unlink the only
 * way into the account (409), and the refusal is what the operator reads then.
 */
export default async function UserIdentitiesPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  const { userId } = await params;
  const [user, identities] = await Promise.all([userById(userId), find(api.users.identities(userId))]);
  const name = callName(user);
  const canUnlink = operator.can("update:users");

  return (
    <Card title="Linked accounts" description={`Accounts at other providers that sign ${name} in to this one.`} flush>
      {identities.length === 0 ? (
        <EmptyState title="None linked">{`${name} signs in through this account's own connection only.`}</EmptyState>
      ) : (
        <>
          {!canUnlink ? (
            <div className="cl-card-notice">
              <Notice title="Read only">
                Your roles do not grant <code className="cl-word">update:users</code>, which unlinking an account needs.
              </Notice>
            </div>
          ) : null}
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">Provider</th>
                  <th scope="col">Their identifier</th>
                  <th scope="col">Address there</th>
                  <th scope="col">Linked</th>
                  {canUnlink ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {identities.map((identity) => (
                  <tr key={identity.connection}>
                    <td>
                      <Badge mono>{identity.connection}</Badge>
                    </td>
                    <td>
                      <span className="cl-mono cl-break">{identity.subject}</span>
                    </td>
                    <td>{identity.email ?? <span className="cl-muted">None given</span>}</td>
                    <td>{day(identity.linked_at)}</td>
                    {canUnlink ? (
                      <td className="cl-row-actions">
                        <ConsequenceButton
                          label="Unlink…"
                          accessibleName={`Unlink ${identity.connection}`}
                          title={`Unlink ${name}'s ${identity.connection} account?`}
                          steps={[
                            `Signing in through ${identity.connection} no longer reaches this account.`,
                            `Signing in there again makes a new account, or links one by its address, as a first sign-in would.`,
                          ]}
                          stops={`Signing in to this account through ${identity.connection}.`}
                          keeps="The account, its other sign-in methods and its sessions."
                          requirement="Needs update:users: you hold it."
                          confirmLabel="Unlink"
                          action={unlinkIdentity.bind(null, userId, identity.connection)}
                        >
                          {`Clavia refuses if it is ${name}'s only way in.`}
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
  );
}
