import { BotIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { EmptyState } from "@/components/app/empty-state";
import { Restricted } from "@/components/app/restricted";
import { Badge } from "@/components/clavia";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { applicationGrantRows, usesClientCredentials } from "@/core/client-grants";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { apiById } from "../data";

export const metadata: Metadata = { title: "Machine applications" };

export default async function ApiApplicationsPage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator, api } = await signedIn();
  const { apiId } = await params;
  const resourceServer = await apiById(apiId);
  if (!operator.can("read:client_grants")) {
    return <Restricted scope="read:client_grants" what="which applications may call this API" />;
  }
  if (!operator.can("read:clients")) {
    return <Restricted scope="read:clients" what="applications" />;
  }
  const [clients, grants] = await Promise.all([
    everyPage((page, perPage) => api.clients.list({ page, perPage })),
    everyPage((page, perPage) => api.clientGrants.onApi(resourceServer.id, { page, perPage })),
  ]);
  // A third-party application never reaches the server's own APIs, whatever is written at the shell.
  const rows = applicationGrantRows(
    clients.items.filter((client) => client.is_first_party || !resourceServer.is_system),
    grants.items,
  );
  const canUpdate = operator.can("update:client_grants");

  return (
    <>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Machine applications</CardTitle>
          <CardDescription>
            {resourceServer.is_system
              ? "Which applications may ask the server's own API for what, as themselves. These grants are written at the shell: each card gives the command."
              : "Which applications may ask this API for what, as themselves, with the client credentials grant: a token request naming it in audience gets the permissions ticked, or fewer if it asks for fewer."}
            {canUpdate || resourceServer.is_system
              ? null
              : " Your roles do not grant update:client_grants, so this is read-only."}
            {clients.complete ? null : " Only the first 500 applications are looked at."}
          </CardDescription>
        </CardHeader>
        {rows.length === 0 ? (
          <EmptyState
            icon={BotIcon}
            title="No machine application"
            description="An application that uses the client credentials grant appears here, to be authorized. Create one on the Applications page, as a machine-to-machine application."
          />
        ) : null}
      </Card>
      {rows.length > 0 ? (
        <ul className="cl-stack">
          {rows.map(({ client, grant }) => (
            <ClientGrantEditor
              key={`${client.client_id}:${grant?.updated_at ?? "none"}`}
              clientId={client.client_id}
              resourceServerId={resourceServer.id}
              audience={resourceServer.identifier}
              title={client.name}
              href={`/applications/${encodeURIComponent(client.client_id)}/apis` as Route}
              detail={client.client_id}
              badges={
                client.is_first_party && usesClientCredentials(client) ? undefined : (
                  <>
                    {client.is_first_party ? null : <Badge>Third-party</Badge>}
                    {usesClientCredentials(client) ? null : <Badge>No client credentials</Badge>}
                  </>
                )
              }
              permissions={resourceServer.permissions}
              grant={grant}
              system={resourceServer.is_system}
              jwt={resourceServer.access_token_format === "jwt"}
              editable={canUpdate && usesClientCredentials(client)}
            />
          ))}
        </ul>
      ) : null}
    </>
  );
}
