import { UsersIcon } from "lucide-react";
import type { Metadata, Route } from "next";

import { EmptyState } from "@/components/app/empty-state";
import { Restricted } from "@/components/app/restricted";
import { Badge } from "@/components/clavia";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { actsForPeople, applicationGrantRows, losingAccess, mayReach } from "@/core/client-grants";
import { signedIn } from "@/server/operator";
import { everyPage } from "@/server/pages";

import { ClientGrantEditor } from "../../../client-grant-editor";
import { UserAccessSwitch } from "../../../user-access-switch";
import { apiById } from "../data";

export const metadata: Metadata = { title: "User access" };

export default async function ApiUserAccessPage({ params }: { params: Promise<{ apiId: string }> }) {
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
  const inEffect = resourceServer.user_access === "granted";
  const canUpdate = operator.can("update:client_grants");

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Who may act for people</CardTitle>
          <CardDescription>
            Roles say what a person may do at this API. This says which applications may ask for their token here, and
            the grants below how much of it each carries, on top of their roles and consent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserAccessSwitch
            key={resourceServer.user_access}
            resourceServerId={resourceServer.id}
            audience={resourceServer.identifier}
            access={resourceServer.user_access}
            losing={losingAccess(rows).map((client) => client.name)}
            system={resourceServer.is_system}
            editable={operator.can("update:resource_servers")}
          />
        </CardContent>
      </Card>
      <Card className="gap-0 pb-0">
        <CardHeader className="pb-4">
          <CardTitle>Applications</CardTitle>
          <CardDescription>
            {inEffect
              ? "What each application may carry on this API when it acts for a person, with the code or the device grant. One without a grant is refused before anyone signs in."
              : "What each application may carry on this API when it acts for a person, once only granted applications are admitted. Until then the grants are kept, but not read: prepare them, then switch."}
            {canUpdate || resourceServer.is_system
              ? null
              : " Your roles do not grant update:client_grants, so this is read-only."}
            {clients.complete ? null : " Only the first 500 applications are looked at."}
          </CardDescription>
        </CardHeader>
        {rows.length === 0 ? (
          <EmptyState
            icon={UsersIcon}
            title="No application acts for people"
            description="An application that uses the authorization code or the device grant appears here, to be granted."
          />
        ) : null}
      </Card>
      {rows.length > 0 ? (
        <ul className="cl-stack">
          {rows.map(({ client, grant }) => {
            const reachable = mayReach(client, resourceServer);

            return (
              <ClientGrantEditor
                key={`${client.client_id}:${grant?.updated_at ?? "none"}:${resourceServer.user_access}`}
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
                      {reachable ? null : <Badge>Registered itself</Badge>}
                    </>
                  )
                }
                permissions={resourceServer.permissions}
                grant={grant}
                system={resourceServer.is_system}
                jwt={resourceServer.access_token_format === "jwt"}
                editable={canUpdate && actsForPeople(client) && reachable}
                subject="user"
                inEffect={inEffect}
              />
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
