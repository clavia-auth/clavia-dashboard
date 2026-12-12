import { ServerIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { EmptyState } from "@/components/app/empty-state";
import { Restricted } from "@/components/app/restricted";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { actsForPeople, apiGrantRows, type ApiGrantRow, mayReach, usesClientCredentials } from "@/core/client-grants";
import type { Client, GrantSubject } from "@/core/management/schemas";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { applicationById } from "../data";

export const metadata: Metadata = { title: "APIs" };

/**
 * What an application may ask each API for: as itself, when it uses the client credentials grant (its client grants),
 * and for the people it acts for, when it uses the code or the device grant (its user grants).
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
  const readOnly = canUpdate ? null : " Your roles do not grant update:client_grants, so this is read-only.";
  const truncated = apis.complete ? null : " Only the first 500 APIs are shown.";
  const asItself = usesClientCredentials(client) || clientGrants.items.length > 0;
  const forPeople = actsForPeople(client) || userGrants.items.length > 0;

  return (
    <>
      {asItself ? (
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>As itself</CardTitle>
            <CardDescription>
              What this application may ask each API for as itself, with the client credentials grant: a token request
              naming the API in <code className="font-mono text-xs">audience</code> gets the permissions ticked here, or
              fewer if it asks for fewer, and is refused anything else.
              {!usesClientCredentials(client)
                ? " It no longer uses the client credentials grant, so what it holds is unused until it does again."
                : null}
              {readOnly}
              {truncated}
            </CardDescription>
          </CardHeader>
          <GrantRows
            rows={apiGrantRows(reachable, clientGrants.items)}
            client={client}
            subject="client"
            editable={canUpdate && usesClientCredentials(client)}
          />
        </Card>
      ) : null}
      {forPeople ? (
        <Card className="gap-0 pb-0">
          <CardHeader className="pb-4">
            <CardTitle>For people</CardTitle>
            <CardDescription>
              What this application may carry on each API when it acts for a person, with the code or the device grant,
              on top of their roles and consent. An API reads it once it admits only granted applications (its User
              access tab); until then the grant is kept, and marked as not read.
              {!actsForPeople(client)
                ? " It no longer uses the code or the device grant, so what it holds is unused until it does again."
                : null}
              {readOnly}
              {truncated}
            </CardDescription>
          </CardHeader>
          <GrantRows
            rows={apiGrantRows(reachable, userGrants.items)}
            client={client}
            subject="user"
            editable={canUpdate && actsForPeople(client)}
          />
        </Card>
      ) : null}
    </>
  );
}

function GrantRows({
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
    return <EmptyState icon={ServerIcon} title="No API yet" description="Register an API on the APIs page first." />;
  }

  return (
    <ul className="divide-y border-t">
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
              <>
                {resourceServer.is_system ? <Badge variant="outline">System</Badge> : null}
                {inEffect ? null : <Badge variant="outline">Not read: every application admitted</Badge>}
                {reachable ? null : <Badge variant="outline">Does not accept it</Badge>}
              </>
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
