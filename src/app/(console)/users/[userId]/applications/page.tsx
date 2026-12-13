import type { Metadata, Route } from "next";
import Link from "next/link";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { withdrawConsent } from "../../actions";
import { userById } from "../data";
import { callName, day } from "../words";

export const metadata: Metadata = { title: "Applications" };

/**
 * What the person allowed each application, one row per application and API. Withdrawing is per application: the
 * Management API withdraws everything it was allowed, on every API, and the dialog says so when that is more than
 * the row.
 */
export default async function UserApplicationsPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  const { userId } = await params;
  const [user, consents] = await Promise.all([userById(userId), find(api.users.consents(userId))]);
  const name = callName(user);
  const canWithdraw = operator.can("update:users");
  const rows = Map.groupBy(consents, (consent) => consent.client_id);

  return (
    <Card
      title="Authorized applications"
      description={`What ${name} allowed each application, on the consent screen or by approving a device. Withdrawing makes the application ask again; tokens it already holds work until they expire.`}
      flush
    >
      {consents.length === 0 ? (
        <EmptyState title="Nothing authorized">
          {`${name} has not allowed any application anything yet. Applications that skip the consent screen are not listed.`}
        </EmptyState>
      ) : (
        <>
          {!canWithdraw ? (
            <div className="cl-card-notice">
              <Notice title="Read only">
                Your roles do not grant <code className="cl-word">update:users</code>, which withdrawing a consent
                needs.
              </Notice>
            </div>
          ) : null}
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">Application</th>
                  <th scope="col">API</th>
                  <th scope="col">Scopes</th>
                  <th scope="col">Allowed</th>
                  {canWithdraw ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {consents.map((consent) => {
                  const apis = rows.get(consent.client_id)?.length ?? 1;

                  return (
                    <tr key={`${consent.client_id}:${consent.audience ?? ""}`}>
                      <td>
                        <span className="cl-badges">
                          <Link href={`/applications/${encodeURIComponent(consent.client_id)}` as Route}>
                            {consent.client_name}
                          </Link>
                          {!consent.is_first_party ? <Badge>Third-party</Badge> : null}
                        </span>
                      </td>
                      <td>
                        {consent.audience === null ? (
                          <span className="cl-muted">None: sign-in only</span>
                        ) : (
                          <span className="cl-mono">{consent.audience}</span>
                        )}
                      </td>
                      <td>
                        <span className="cl-badges">
                          {consent.scopes.map((scope) => (
                            <Badge key={scope} mono>
                              {scope}
                            </Badge>
                          ))}
                        </span>
                      </td>
                      <td>
                        {day(consent.granted_at)}
                        {consent.updated_at !== consent.granted_at ? (
                          <span className="cl-sub">Widened {day(consent.updated_at)}</span>
                        ) : null}
                      </td>
                      {canWithdraw ? (
                        <td className="cl-row-actions">
                          <ConsequenceButton
                            label="Withdraw…"
                            accessibleName={`Withdraw what ${consent.client_name} was allowed`}
                            title={`Withdraw what ${name} allowed ${consent.client_name}?`}
                            confirmLabel="Withdraw"
                            action={withdrawConsent.bind(null, userId, consent.client_id)}
                          >
                            {`${consent.client_name} asks ${name} again at its next sign-in. Tokens it already holds work until they expire.${apis > 1 ? ` This withdraws what it was allowed on all ${apis} APIs listed for it, not this row alone.` : ""}`}
                          </ConsequenceButton>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
