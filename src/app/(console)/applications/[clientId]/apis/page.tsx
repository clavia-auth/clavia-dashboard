import type { Metadata, Route } from "next";

import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { actsForPeople, apiGrantRows, type ApiGrantRow, mayReach, usesClientCredentials } from "@/core/client-grants";
import type { Client, GrantSubject } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { applicationById } from "../data";
import { userGrantExplanation } from "./words";

export const metadata: Metadata = { title: "APIs" };

/**
 * What an application may ask each API for: for the people it acts for, when it uses the code or the device grant (its
 * user grants), and as itself, when it uses the client credentials grant (its client grants). One card per API, the
 * same card as on the API's own tabs; a system API's is written at the shell, and its card gives the command.
 */
export default async function ApplicationApisPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { operator, api } = await signedIn();
  const { clientId } = await params;
  const client = await applicationById(clientId);
  if (!operator.can("read:client_grants")) {
    return <Restricted scope="read:client_grants" what="what this application may call" />;
  }
  if (!operator.can("read:resource_servers")) {
    return <Restricted scope="read:resource_servers" what="APIs" />;
  }
  const [apis, clientGrants, userGrants] = await Promise.all([
    everyPage((page, perPage) => api.resourceServers.list({ page, perPage })),
    everyPage((page, perPage) => api.clientGrants.ofClient(client.client_id, { page, perPage })),
    everyPage((page, perPage) => api.userGrants.ofClient(client.client_id, { page, perPage })),
  ]);
  // A third-party application never reaches the server's own APIs, whatever is written at the shell.
  const reachable = apis.items.filter((resourceServer) => client.is_first_party || !resourceServer.is_system);
  const canUpdate = operator.can("update:client_grants");
  const asItself = usesClientCredentials(client) || clientGrants.items.length > 0;
  const forPeople = actsForPeople(client) || userGrants.items.length > 0;

  return (
    <>
      {!canUpdate ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:client_grants</code>, which changing what an
          application may ask an API for needs.
        </Notice>
      ) : null}
      {!apis.complete ? <Notice title="Only the first 500 APIs are shown" /> : null}
      {forPeople ? (
        <section className="flex flex-col gap-4" aria-labelledby="for-people">
          <div className="cl-section-head">
            <h2 id="for-people" className="cl-section-title">
              For people
            </h2>
            <p className="cl-section-desc">
              {`What ${client.name} may carry on each API when it acts for someone who signed in, with the code or the device grant, on top of their roles and consent. An API reads it once it admits only granted applications; one that admits every application keeps it, unread.`}
              {!actsForPeople(client)
                ? " It no longer uses the code or the device grant, so what it holds is unused until it does again."
                : null}
            </p>
          </div>
          <GrantCards
            rows={apiGrantRows(reachable, userGrants.items)}
            client={client}
            subject="user"
            editable={canUpdate && actsForPeople(client)}
          />
        </section>
      ) : null}
      {asItself ? (
        <section className="flex flex-col gap-4" aria-labelledby="for-itself">
          <div className="cl-section-head">
            <h2 id="for-itself" className="cl-section-title">
              For itself
            </h2>
            <p className="cl-section-desc">
              {`What ${client.name} may ask each API for as itself, with the client credentials grant: a token request naming the API as its audience gets the permissions ticked, or fewer if it asks for fewer, and is refused anything else.`}
              {!usesClientCredentials(client)
                ? " It no longer uses the client credentials grant, so what it holds is unused until it does again."
                : null}
            </p>
          </div>
          <GrantCards
            rows={apiGrantRows(reachable, clientGrants.items)}
            client={client}
            subject="client"
            editable={canUpdate && usesClientCredentials(client)}
          />
        </section>
      ) : null}
      {!asItself && !forPeople ? (
        <Card>
          <EmptyState title="It calls no API">
            It neither signs people in nor uses the client credentials grant, so no API could give it a token.
          </EmptyState>
        </Card>
      ) : null}
    </>
  );
}

function GrantCards({
  rows,
  client,
  subject,
  editable,
}: {
  rows: readonly ApiGrantRow[];
  client: Client;
  subject: GrantSubject;
  editable: boolean;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <EmptyState title="No API yet">Register an API on the APIs page first.</EmptyState>
      </Card>
    );
  }

  return (
    <ul className="cl-stack">
      {rows.map(({ api: resourceServer, grant }) => {
        const inEffect = subject === "client" || resourceServer.user_access === "granted";
        const reachable = subject === "client" || mayReach(client, resourceServer);

        return (
          <ClientGrantEditor
            key={`${subject}:${resourceServer.id}:${grant?.updated_at ?? "none"}:${resourceServer.user_access}`}
            clientId={client.client_id}
            resourceServerId={resourceServer.id}
            audience={resourceServer.identifier}
            title={resourceServer.name}
            href={`/apis/${resourceServer.id}${subject === "user" ? "/user-access" : ""}` as Route}
            detail={resourceServer.identifier}
            badges={
              resourceServer.is_system || !inEffect || !reachable ? (
                <>
                  {resourceServer.is_system ? <Badge>System</Badge> : null}
                  {inEffect ? null : <Badge>Not read: every application admitted</Badge>}
                  {reachable ? null : <Badge>Does not accept it</Badge>}
                </>
              ) : undefined
            }
            explanation={
              subject === "user" && !resourceServer.is_system
                ? userGrantExplanation(resourceServer, client.name, reachable)
                : undefined
            }
            permissions={resourceServer.permissions}
            grant={grant}
            system={resourceServer.is_system}
            jwt={resourceServer.access_token_format === "jwt"}
            editable={editable && reachable}
            subject={subject}
            inEffect={inEffect}
          />
        );
      })}
    </ul>
  );
}
