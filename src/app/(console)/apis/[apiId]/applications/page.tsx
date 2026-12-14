import type { Metadata, Route } from "next";

import { Restricted } from "@/components/app/restricted";
import { Badge, Card, EmptyState, Notice } from "@/components/clavia";
import { applicationGrantRows, usesClientCredentials } from "@/core/client-grants";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { apiById } from "../data";

export const metadata: Metadata = { title: "Machine access" };

/**
 * The applications that call the API as themselves, with the client credentials grant, and what each may ask it for:
 * one card per machine application (its client grant), the same card as on the application's APIs tab. A system API's
 * grants are written at the shell, and each card gives the command.
 */
export default async function ApiMachineAccessPage({ params }: { params: Promise<{ apiId: string }> }) {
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
      <div className="cl-section-head">
        <h2 className="cl-section-title">Machine access</h2>
        <p className="cl-section-desc">
          {resourceServer.is_system
            ? `Applications that call ${resourceServer.name} as themselves, and what each may do. These grants are written at the shell: each card gives the command.`
            : `Applications that call ${resourceServer.name} as themselves, with the client credentials grant, and what each may do: a token request naming it as its audience gets the permissions ticked, or fewer if it asks for fewer.`}
        </p>
      </div>
      {!canUpdate && !resourceServer.is_system ? (
        <Notice title="Read only">
          Your roles do not grant <code className="cl-word">update:client_grants</code>, which changing what an
          application may ask an API for needs.
        </Notice>
      ) : null}
      {!clients.complete ? <Notice title="Only the first 500 applications are looked at" /> : null}
      {rows.length === 0 ? (
        <Card>
          <EmptyState title="No machine application">
            An application that uses the client credentials grant appears here, to be authorized. Create one on the
            Applications page, as a machine-to-machine application.
          </EmptyState>
        </Card>
      ) : (
        <ul className="cl-stack">
          {rows.map(({ client, grant }) => (
            <ClientGrantEditor
              key={client.client_id}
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
      )}
    </>
  );
}
