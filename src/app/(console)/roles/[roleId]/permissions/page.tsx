import type { Metadata } from "next";

import { Restricted } from "@/components/app/restricted";
import { Button, Card, EmptyState, Notice } from "@/components/clavia";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { permissionKey } from "../../words";
import { holderCount, roleById } from "../data";
import { PermissionsEditor } from "./permissions-editor";

export const metadata: Metadata = { title: "Permissions" };

/** As many APIs as one page of the Management API gives: the newest first. */
const APIS = 100;

export default async function RolePermissionsPage({ params }: { params: Promise<{ roleId: string }> }) {
  const { operator, api } = await signedIn();
  if (!operator.can("read:resource_servers")) {
    return <Restricted scope="read:resource_servers" what="the APIs whose permissions a role grants" />;
  }
  const { roleId } = await params;
  const [role, holders, apis] = await Promise.all([
    roleById(roleId),
    holderCount(roleId),
    load(api.resourceServers.list({ perPage: APIS })),
  ]);

  if (apis.total === 0) {
    return (
      <Card>
        <EmptyState
          title="No APIs yet"
          action={operator.can("create:resource_servers") ? <Button href="/apis">Open APIs</Button> : undefined}
        >
          A role grants the permissions an API defines. Register an API and its permissions first.
        </EmptyState>
      </Card>
    );
  }
  const shown = new Set(apis.items.map((resourceServer) => resourceServer.id));
  const elsewhere = role.permissions.filter((permission) => !shown.has(permission.resource_server_id)).length;

  return (
    <>
      {apis.total > apis.items.length ? (
        <Notice tone="attention" title={`The first ${apis.items.length} of ${apis.total} APIs, newest first`}>
          {elsewhere > 0
            ? `The role also grants ${elsewhere} ${elsewhere === 1 ? "permission" : "permissions"} on APIs not shown here. Saving keeps them as they are.`
            : "Older APIs are not shown, and the role grants nothing on them. Change what it grants there through the Management API."}
        </Notice>
      ) : null}
      <PermissionsEditor
        roleId={role.id}
        roleName={role.name}
        holders={holders}
        provisionable={role.provisionable}
        apis={apis.items}
        granted={role.permissions.map(permissionKey)}
        editable={operator.can("update:roles")}
      />
    </>
  );
}
