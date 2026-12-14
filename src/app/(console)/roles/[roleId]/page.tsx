import type { ManagementApi } from "@/core/management/management-api";
import type { RoleWithPermissions } from "@/core/management/schemas";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { systemApisHeld } from "../words";
import { roleById } from "./data";
import { RoleSettingsForm } from "./role-settings-form";

export default async function RoleSettingsPage({ params }: { params: Promise<{ roleId: string }> }) {
  const { operator, api } = await signedIn();
  const { roleId } = await params;

  const role = await roleById(roleId);
  // Without read:resource_servers the page cannot tell which APIs are the server's own; Clavia's refusal then says so.
  const blocking = operator.can("read:resource_servers") ? await systemApisOf(role, api) : [];

  return <RoleSettingsForm role={role} editable={operator.can("update:roles")} blockingApis={blocking} />;
}

/**
 * The system APIs (the Management API) the role holds a permission on, which a directory may never grant. Read API
 * by API, only those the role reaches: the list is newest first, so the system APIs, made first, are the last of it.
 */
async function systemApisOf(role: RoleWithPermissions, api: ManagementApi): Promise<string[]> {
  const ids = [...new Set(role.permissions.map((permission) => permission.resource_server_id))];
  const apis = await Promise.all(ids.map((id) => load(api.resourceServers.get(id))));

  return systemApisHeld(role.permissions, apis);
}
