import type { Metadata } from "next";

import { Notice } from "@/components/clavia";
import { signedIn } from "@/server/operator";

import { apiById, holdersOnApi } from "../data";
import { PermissionsEditor } from "./permissions-editor";

export const metadata: Metadata = { title: "Permissions" };

/**
 * What a token for the API may carry, as scopes. A system API's are the server's own, brought up to date at the shell.
 * Who holds them (roles and grants) is read while the table shows, for the warning a removal brings up: the page never
 * waits for it.
 */
export default async function ApiPermissionsPage({ params }: { params: Promise<{ apiId: string }> }) {
  const { operator } = await signedIn();
  const { apiId } = await params;
  const resourceServer = await apiById(apiId);
  const editable = operator.can("update:resource_servers") && !resourceServer.is_system;

  return (
    <>
      {resourceServer.is_system ? (
        <Notice title="The server's own permissions">
          They are brought up to date by <code className="cl-word">bin/clavia management-api:register</code>, never
          changed here.
        </Notice>
      ) : null}
      <PermissionsEditor
        apiId={resourceServer.id}
        apiName={resourceServer.name}
        permissions={resourceServer.permissions}
        editable={editable}
        system={resourceServer.is_system}
        holders={editable && resourceServer.permissions.length > 0 ? holdersOnApi(resourceServer.id) : null}
      />
    </>
  );
}
