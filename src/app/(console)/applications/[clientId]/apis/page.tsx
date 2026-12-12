import { ServerIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { EmptyState } from "@/components/app/empty-state";
import { Restricted } from "@/components/app/restricted";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGrantRows, usesClientCredentials } from "@/core/client-grants";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { applicationById } from "../data";

export const metadata: Metadata = { title: "APIs" };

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
  const [apis, grants] = await Promise.all([
    everyPage((page, perPage) => api.resourceServers.list({ page, perPage })),
    everyPage((page, perPage) => api.clientGrants.ofClient(client.client_id, { page, perPage })),
  ]);
  // A third-party application never reaches the server's own APIs, whatever is written at the shell.
  const rows = apiGrantRows(
    apis.items.filter((resourceServer) => client.is_first_party || !resourceServer.is_system),
    grants.items,
  );
  const editable = operator.can("update:client_grants") && usesClientCredentials(client);

  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-4">
        <CardTitle>APIs</CardTitle>
        <CardDescription>
          What this application may ask each API for as itself, with the client credentials grant: a token request
          naming the API in <code className="font-mono text-xs">audience</code> gets the permissions ticked here, or
          fewer if it asks for fewer, and is refused anything else.
          {!usesClientCredentials(client)
            ? " It no longer uses the client credentials grant, so what it holds is unused until it does again."
            : null}
          {operator.can("update:client_grants")
            ? null
            : " Your roles do not grant update:client_grants, so this is read-only."}
          {apis.complete ? null : " Only the first 500 APIs are shown."}
        </CardDescription>
      </CardHeader>
      {rows.length === 0 ? (
        <EmptyState icon={ServerIcon} title="No API yet" description="Register an API on the APIs page first." />
      ) : (
        <ul className="divide-y border-t">
          {rows.map(({ api: resourceServer, grant }) => (
            <ClientGrantEditor
              key={`${resourceServer.id}:${grant?.updated_at ?? "none"}`}
              clientId={client.client_id}
              resourceServerId={resourceServer.id}
              audience={resourceServer.identifier}
              title={resourceServer.name}
              href={`/apis/${resourceServer.id}` as Route}
              detail={resourceServer.identifier}
              badges={resourceServer.is_system ? <Badge variant="outline">System</Badge> : undefined}
              permissions={resourceServer.permissions}
              grant={grant}
              system={resourceServer.is_system}
              jwt={resourceServer.access_token_format === "jwt"}
              editable={editable}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
