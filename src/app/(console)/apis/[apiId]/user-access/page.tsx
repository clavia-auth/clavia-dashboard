import type { Metadata, Route } from "next";

import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { actsForPeople, applicationGrantRows, losingAccess, mayReach, userAccessCommand } from "@/core/client-grants";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor, ShellCommand } from "../../../client-grant-editor";
import { apiById } from "../data";
import { UserAccessChoice } from "./user-access-choice";

export const metadata: Metadata = { title: "Access for people" };

/**
 * Which applications may act for people on the API (every one, or only granted ones), then one card per application
 * acting for people with what it may carry there (its user grant), the same card as on the application's APIs tab. A
 * system API's choice and grants are made at the shell, and the page gives the commands.
 */
export default async function ApiAccessForPeoplePage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator, api } = await signedIn();
  const { apiId } = await params;
  const resourceServer = await apiById(apiId);
  if (!operator.can("read:client_grants")) {
    return <Restricted scope="read:client_grants" what="which applications may act for people on this API" />;
  }
  if (!operator.can("read:clients")) {
    return <Restricted scope="read:clients" what="applications" />;
  }
  const [clients, grants] = await Promise.all([
    everyPage((page, perPage) => api.clients.list({ page, perPage })),
    everyPage((page, perPage) => api.userGrants.onApi(resourceServer.id, { page, perPage })),
  ]);
  // A third-party application never reaches the server's own APIs, whatever is written at the shell.
  const rows = applicationGrantRows(
    clients.items.filter((client) => client.is_first_party || !resourceServer.is_system),
    grants.items,
    "user",
  );
  const system = resourceServer.is_system;
  const granted = resourceServer.user_access === "granted";
  const canUpdate = operator.can("update:client_grants");
  const command = userAccessCommand(resourceServer.identifier, granted ? "all" : "granted");

  return (
    <>
      <Card
        title="Who may act for people"
        description="Roles say what a person may do here. This says which applications may ask for a person's token here."
      >
        {system ? (
          <div className="cl-form">
            <p className="cl-text">
              {granted
                ? `Only the applications granted below may act for operators on ${resourceServer.name}.`
                : `Every first-party application may act for operators on ${resourceServer.name}.`}{" "}
              It is chosen at the shell, never here: grant the applications that need it first, then run
            </p>
            <ShellCommand command={command} />
          </div>
        ) : (
          <UserAccessChoice
            resourceServerId={resourceServer.id}
            name={resourceServer.name}
            access={resourceServer.user_access}
            jwt={resourceServer.access_token_format === "jwt"}
            losing={losingAccess(rows.filter(({ client }) => mayReach(client, resourceServer))).map(
              (client) => client.name,
            )}
            editable={operator.can("update:resource_servers")}
          />
        )}
      </Card>
      {!granted && !system && rows.length > 0 ? (
        <Notice title="These grants are kept, not read">
          {`${resourceServer.name} admits every application acting for people: prepare the grants below, then choose “Only granted applications”.`}
        </Notice>
      ) : null}
      {!canUpdate && !system ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:client_grants</code>, which changing what an
          application may carry for people needs.
        </Notice>
      ) : null}
      {!clients.complete ? <Notice title="Only the first 500 applications are looked at" /> : null}
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No application acts for people">
            An application that uses the authorization code or the device grant appears here, to be granted.
          </EmptyState>
        </Card>
      ) : (
        <ul className="cl-stack">
          {rows.map(({ client, grant }) => {
            const reachable = mayReach(client, resourceServer);

            return (
              <ClientGrantEditor
                key={client.client_id}
                clientId={client.client_id}
                resourceServerId={resourceServer.id}
                audience={resourceServer.identifier}
                title={client.name}
                href={`/applications/${encodeURIComponent(client.client_id)}/apis` as Route}
                detail={client.client_id}
                badges={
                  client.is_first_party && actsForPeople(client) && reachable ? undefined : (
                    <>
                      {client.is_first_party ? null : <Badge>Third-party</Badge>}
                      {actsForPeople(client) ? null : <Badge>Acts for nobody</Badge>}
                      {reachable ? null : <Badge>Unvetted: not accepted here</Badge>}
                    </>
                  )
                }
                permissions={resourceServer.permissions}
                grant={grant}
                system={system}
                jwt={resourceServer.access_token_format === "jwt"}
                editable={canUpdate && actsForPeople(client) && reachable}
                subject="user"
                inEffect={granted}
              />
            );
          })}
        </ul>
      )}
    </>
  );
}
