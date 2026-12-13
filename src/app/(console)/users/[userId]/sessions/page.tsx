import type { Metadata, Route } from "next";
import Link from "next/link";
import { Fragment } from "react";

import { ConsequenceButton } from "@/components/app/consequence-button";
import { RelativeTime } from "@/components/app/relative-time";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { find } from "@/server/load";
import { signedIn } from "@/server/operator";

import { endAllSessions, endSession } from "../../actions";
import { userById } from "../data";
import { callName } from "../words";
import { shortSid, signInMethods } from "./methods";

export const metadata: Metadata = { title: "Sessions" };

/**
 * Where the person is signed in at Clavia, and the way to end it. Ending a session revokes no token: Clavia tells
 * the applications that signed in through it and registered a back-channel logout URI, and the tokens already issued
 * run to their expiry (the Management API's `DELETE /users/{id}/sessions`).
 */
export default async function UserSessionsPage({ params }: { params: Promise<{ userId: string }> }) {
  const { operator, api } = await signedIn();
  const { userId } = await params;
  const [user, sessions] = await Promise.all([userById(userId), find(api.users.sessions(userId))]);
  const name = callName(user);
  const canEnd = operator.can("update:users");
  const count = sessions.length;

  return (
    <Card
      title="Browser sessions"
      description={`Where ${name} is signed in at Clavia. Ending a session signs them out of it, and tells the applications that used it.`}
      actions={
        canEnd && count > 0 ? (
          <ConsequenceButton
            label="End every session…"
            variant="danger-outline"
            title={count === 1 ? `End ${name}'s session?` : `End ${name}'s ${count} sessions?`}
            steps={[
              `${name} is signed out of Clavia in every browser: the next sign-in asks for their credentials again.`,
              "Each application that signed in through these sessions and registered a back-channel logout URI is told, and ends its own sign-in.",
            ]}
            stops={`The ${count === 1 ? "browser session" : `${count} browser sessions`}, and the applications' sign-ins through them.`}
            keeps="Access and refresh tokens already issued, until they expire or are revoked."
            requirement="Needs update:users: you hold it."
            confirmLabel={count === 1 ? "End the session" : `End ${count} sessions`}
            action={endAllSessions.bind(null, userId)}
          >
            {`${name} can sign in again at once. To keep them out, deactivate the account instead.`}
          </ConsequenceButton>
        ) : null
      }
      flush
    >
      {count === 0 ? (
        <EmptyState title="Not signed in">{`${name} has no session open at Clavia.`}</EmptyState>
      ) : (
        <>
          {!canEnd ? (
            <div className="cl-card-notice">
              <Notice title="Read only">
                Your roles do not grant <code className="cl-word">update:users</code>, which ending a session needs.
              </Notice>
            </div>
          ) : null}
          <div className="cl-table-wrap">
            <table className="cl-table">
              <thead>
                <tr>
                  <th scope="col">Signed in</th>
                  <th scope="col">How</th>
                  <th scope="col">Applications</th>
                  <th scope="col">Expires</th>
                  {canEnd ? (
                    <th scope="col">
                      <span className="cl-sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.sid}>
                    <td>
                      <RelativeTime value={session.created_at} />
                      <span className="cl-sub cl-mono" title={session.sid}>
                        {shortSid(session.sid)}
                      </span>
                    </td>
                    <td>
                      <span className="cl-badges">
                        {signInMethods(session.amr).map((method) => (
                          <Badge key={method}>{method}</Badge>
                        ))}
                        <Badge mono>{session.connection}</Badge>
                      </span>
                    </td>
                    <td>
                      {session.clients.length === 0 ? (
                        <span className="cl-muted">None yet</span>
                      ) : (
                        session.clients.map((client, index) => (
                          <Fragment key={client.client_id}>
                            {index > 0 ? ", " : null}
                            <Link href={`/applications/${encodeURIComponent(client.client_id)}` as Route}>
                              {client.name}
                            </Link>
                          </Fragment>
                        ))
                      )}
                    </td>
                    <td>
                      <RelativeTime value={session.expires_at} />
                      <span className="cl-sub">at the latest</span>
                    </td>
                    {canEnd ? (
                      <td className="cl-row-actions">
                        <ConsequenceButton
                          label="End…"
                          accessibleName={`End session ${shortSid(session.sid)}`}
                          title="End this session?"
                          confirmLabel="End the session"
                          action={endSession.bind(null, userId, session.sid)}
                        >
                          {session.clients.length === 0
                            ? `That browser is signed out of Clavia. No application signed in through it. ${name}'s other sessions are left alone.`
                            : `That browser is signed out of Clavia, and the applications that signed in through it and registered a back-channel logout URI are told. Tokens already issued work until they expire; ${name}'s other sessions are left alone.`}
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
