import "server-only";

import { createManagementClient, ManagementError as CoreManagementError } from "@clavia-auth/core/management";

import type {
  AuditEventsApi,
  AuditQuery,
  AuthorizationApi,
  BrandingApi,
  ByIdsQuery,
  ClientGrantsApi,
  ClientsApi,
  ConnectionsApi,
  CustomDomainsApi,
  InitialAccessTokensApi,
  ListQuery,
  ManagementApi,
  OrganizationsApi,
  ProvisioningTokensApi,
  ResourceServersApi,
  RolesApi,
  SamlKeysApi,
  EncryptionKeysApi,
  SigningKeysApi,
  TenantsApi,
  TokenPageQuery,
  UsersApi,
  WebhooksApi,
} from "@/core/management/management-api";
import type { Page } from "@/core/management/schemas";

import { type ConflictMeaning, managementError } from "./problems";

/** The operator's access token, or where to read it: asked before every call. */
export type AccessToken = string | (() => string | Promise<string>);

/**
 * The Management API as the dashboard uses it, on behalf of one operator: `@clavia-auth/core/management`'s
 * client, typed by the contract it is generated from, called with the operator's own access token, so they see
 * only what their roles allow. This class only names the operations as the dashboard's pages do
 * ({@link ManagementApi}) and turns the SDK's refusal into the dashboard's ({@link managementError}). Nothing is
 * cached: each answer is read fresh, as the operator is entitled to it now.
 */
export class ClaviaManagementApi implements ManagementApi {
  readonly users: UsersApi;
  readonly clients: ClientsApi;
  readonly resourceServers: ResourceServersApi;
  readonly clientGrants: ClientGrantsApi;
  readonly userGrants: ClientGrantsApi;
  readonly authorization: AuthorizationApi;
  readonly roles: RolesApi;
  readonly connections: ConnectionsApi;
  readonly signingKeys: SigningKeysApi;
  readonly samlKeys: SamlKeysApi;
  readonly encryptionKeys: EncryptionKeysApi;
  readonly initialAccessTokens: InitialAccessTokensApi;
  readonly provisioningTokens: ProvisioningTokensApi;
  readonly webhooks: WebhooksApi;
  readonly tenants: TenantsApi;
  readonly customDomains: CustomDomainsApi;
  readonly organizations: OrganizationsApi;
  readonly branding: BrandingApi;
  readonly auditEvents: AuditEventsApi;

  /** `baseUrl` is the Management API's origin (`https://management.{domain}`); its paths are under `/api/v1`. */
  constructor(baseUrl: string, accessToken: AccessToken, fetcher: typeof fetch = fetch) {
    const api = createManagementClient({
      baseUrl: `${baseUrl.replace(/\/+$/, "")}/api/v1`,
      accessToken: typeof accessToken === "string" ? () => accessToken : accessToken,
      fetch: (input, init) => fetcher(input, init),
    });

    this.users = {
      list: (query) =>
        byIds(query, () =>
          call(
            api.users.list({
              ...listParameters(query),
              ...idsParameter(query),
              ...(query?.createdSince === undefined ? {} : { created_since: query.createdSince.toISOString() }),
            }),
          ),
        ),
      get: (userId) => call(api.users.get(userId)),
      create: (user) => call(api.users.create(user)),
      update: (userId, changes) => call(api.users.update(userId, changes)),
      delete: (userId) => call(api.users.delete(userId)),
      resetMfa: (userId) => call(api.users.resetMfa(userId)),
      sendPasswordLink: (userId) => call(api.users.sendPasswordLink(userId)),
      passkeys: (userId) => call(api.users.listPasskeys(userId)),
      removePasskey: (userId, passkeyId) => call(api.users.removePasskey(userId, passkeyId)),
      sessions: (userId) => call(api.users.listSessions(userId)),
      endSessions: (userId) => call(api.users.endSessions(userId)),
      endSession: (userId, sid) => call(api.users.endSession(userId, sid)),
      consents: (userId) => call(api.users.listConsents(userId)),
      withdrawConsent: (userId, clientId) => call(api.users.withdrawConsent(userId, clientId)),
      identities: (userId) => call(api.users.listIdentities(userId)),
      unlinkIdentity: (userId, connection) => call(api.users.unlinkIdentity(userId, connection)),
      roles: (userId) => call(api.users.listRoles(userId)),
      replaceRoles: (userId, roleIds) => call(api.users.setRoles(userId, { role_ids: [...roleIds] })),
      permissions: (userId, organizationId) =>
        call(api.users.listPermissions(userId, organizationId === undefined ? {} : { organization: organizationId })),
      organizations: (userId) => call(api.users.listOrganizations(userId)),
    };

    this.clients = {
      list: (query) =>
        byIds(query, () =>
          call(
            api.clients.list({
              ...listParameters(query),
              ...idsParameter(query),
              ...(query?.registration === undefined ? {} : { registration: query.registration }),
            }),
          ),
        ),
      get: (clientId) => call(api.clients.get(clientId)),
      create: (client) => call(api.clients.create(client)),
      update: (clientId, changes) => call(api.clients.update(clientId, changes), "changed"),
      delete: (clientId) => call(api.clients.delete(clientId)),
      rotateSecret: (clientId) => call(api.clients.rotateSecret(clientId)),
      replaceConnections: (clientId, connections) =>
        call(api.clients.setConnections(clientId, { connections: [...connections] })),
      logo: async (clientId) => {
        const image = await call(api.clients.getLogo(clientId));

        return { type: image.type || "application/octet-stream", bytes: await image.arrayBuffer() };
      },
      // The image is sent as it is, with its own type: Clavia decides what it is from its content.
      setLogo: (clientId, logo) => call(api.clients.setLogo(clientId, new Blob([logo.bytes], { type: logo.type }))),
      removeLogo: (clientId) => call(api.clients.removeLogo(clientId)),
    };

    this.resourceServers = {
      list: (query) => call(api.resourceServers.list(listParameters(query))),
      get: (id) => call(api.resourceServers.get(id)),
      create: (resourceServer) => call(api.resourceServers.create(resourceServer)),
      update: (id, changes) => call(api.resourceServers.update(id, changes)),
      delete: (id) => call(api.resourceServers.delete(id)),
    };

    this.clientGrants = {
      ofClient: (clientId, query) => call(api.clients.listGrants(clientId, listParameters(query))),
      onApi: (id, query) => call(api.resourceServers.listGrants(id, listParameters(query))),
      set: (clientId, id, scopes) => call(api.clients.setGrant(clientId, id, { scopes: [...scopes] })),
      remove: (clientId, id) => call(api.clients.removeGrant(clientId, id)),
    };

    this.userGrants = {
      ofClient: (clientId, query) => call(api.clients.listUserGrants(clientId, listParameters(query))),
      onApi: (id, query) => call(api.resourceServers.listUserGrants(id, listParameters(query))),
      set: (clientId, id, scopes) => call(api.clients.setUserGrant(clientId, id, { scopes: [...scopes] })),
      remove: (clientId, id) => call(api.clients.removeUserGrant(clientId, id)),
    };

    this.authorization = {
      get: (id) => call(api.resourceServers.getAuthorization(id)),
      put: (id, body) => call(api.resourceServers.putAuthorization(id, body)),
      turnOff: (id) => call(api.resourceServers.deleteAuthorization(id)),
      deleteStore: (id) => call(api.resourceServers.deleteAuthorization(id, { confirm: "delete" })),
      models: (id, query) => call(api.resourceServers.listAuthorizationModels(id, tokenPageParameters(query))),
      relationships: (id, object, query) =>
        call(api.resourceServers.listRelationships(id, { object, ...tokenPageParameters(query) })),
      evaluate: (id, body) => call(api.resourceServers.evaluateAuthorization(id, body)),
    };

    this.roles = {
      list: (query = {}) => {
        const { resourceServer, ...rest } = query;

        return byIds(query, () =>
          call(
            api.roles.list({
              ...listParameters(rest),
              ...idsParameter(rest),
              ...(resourceServer === undefined ? {} : { resource_server: resourceServer }),
            }),
          ),
        );
      },
      get: (roleId) => call(api.roles.get(roleId)),
      create: (role) => call(api.roles.create(role)),
      update: (roleId, changes) => call(api.roles.update(roleId, changes)),
      delete: (roleId) => call(api.roles.delete(roleId)),
      holders: (roleId, query) => call(api.roles.listUsers(roleId, listParameters(query))),
      give: (roleId, userIds) => call(api.roles.assign(roleId, { user_ids: [...userIds] })),
      take: (roleId, userId) => call(api.roles.unassign(roleId, userId)),
    };

    this.connections = {
      list: () => call(api.connections.list()),
      get: (name) => call(api.connections.get(name)),
      create: (connection) => call(api.connections.create(connection)),
      update: (name, changes) => call(api.connections.update(name, changes), "changed"),
      delete: (name) => call(api.connections.delete(name)),
      refreshMetadata: (name) => call(api.connections.refreshMetadata(name)),
      passwordScreening: () => call(api.connections.getPasswordScreening()),
    };

    this.signingKeys = {
      list: () => call(api.signingKeys.list()),
      rotate: (options) => call(api.signingKeys.rotate(options?.revoke === true ? { revoke: true } : undefined)),
      prepareNext: () => call(api.signingKeys.prepareNext()),
      revoke: (kid) => call(api.signingKeys.revoke(kid)),
      previewRevocation: (kid) => call(api.signingKeys.previewRevocation(kid)),
    };

    this.samlKeys = {
      list: () => call(api.samlKeys.list()),
      rotate: () => call(api.samlKeys.rotate()),
    };

    this.encryptionKeys = {
      list: () => call(api.encryptionKeys.list()),
      rotate: () => call(api.encryptionKeys.rotate()),
      prepareNext: () => call(api.encryptionKeys.prepareNext()),
    };

    this.initialAccessTokens = {
      list: ({ state, ...query } = {}) =>
        call(api.initialAccessTokens.list({ ...listParameters(query), ...(state === undefined ? {} : { state }) })),
      policy: () => call(api.initialAccessTokens.getClientRegistration()),
      issue: (token) => call(api.initialAccessTokens.issue(token)),
      revoke: (tokenId) => call(api.initialAccessTokens.revoke(tokenId)),
    };

    this.provisioningTokens = {
      list: ({ connection, ...query } = {}) =>
        call(
          api.provisioningTokens.list({
            ...listParameters(query),
            ...(connection !== undefined ? { connection } : {}),
          }),
        ),
      issue: (token) => call(api.provisioningTokens.issue(token)),
      revoke: (tokenId) => call(api.provisioningTokens.revoke(tokenId)),
    };

    this.webhooks = {
      list: () => call(api.webhooks.list()),
      get: (webhookId) => call(api.webhooks.get(webhookId)),
      create: (body) => call(api.webhooks.create(body)),
      update: (webhookId, body) => call(api.webhooks.update(webhookId, body)),
      delete: (webhookId) => call(api.webhooks.delete(webhookId)),
      rotateSecret: (webhookId) => call(api.webhooks.rotateSecret(webhookId)),
      test: (webhookId) => call(api.webhooks.test(webhookId)),
      deliveries: (webhookId, query) => call(api.webhooks.listDeliveries(webhookId, listParameters(query))),
    };

    this.tenants = {
      list: (query) => byIds(query, () => call(api.tenants.list({ ...listParameters(query), ...idsParameter(query) }))),
      get: (tenantId) => call(api.tenants.get(tenantId)),
      create: (tenant) => call(api.tenants.create(tenant)),
      update: (tenantId, changes) => call(api.tenants.update(tenantId, changes)),
      delete: (tenantId) => call(api.tenants.delete(tenantId, { confirm: "delete" })),
      keys: (tenantId) => call(api.tenants.getKeys(tenantId)),
      setKeys: (tenantId, keys) => call(api.tenants.setKeys(tenantId, keys)),
    };

    this.customDomains = {
      list: () => call(api.customDomains.list()),
      get: (customDomainId) => call(api.customDomains.get(customDomainId)),
      create: (domain) => call(api.customDomains.create(domain)),
      verify: (customDomainId) => call(api.customDomains.verify(customDomainId)),
      delete: (customDomainId) => call(api.customDomains.delete(customDomainId)),
    };

    this.organizations = {
      list: (query) => call(api.organizations.list(listParameters(query))),
      get: (organizationId) => call(api.organizations.get(organizationId)),
      create: (organization) => call(api.organizations.create(organization)),
      update: (organizationId, changes) => call(api.organizations.update(organizationId, changes)),
      delete: (organizationId) => call(api.organizations.delete(organizationId)),
      members: (organizationId, query) => call(api.organizations.listMembers(organizationId, listParameters(query))),
      addMembers: (organizationId, userIds) =>
        call(api.organizations.addMembers(organizationId, { user_ids: [...userIds] })),
      removeMember: (organizationId, userId) => call(api.organizations.removeMember(organizationId, userId)),
      memberRoles: (organizationId, userId) => call(api.organizations.listMemberRoles(organizationId, userId)),
      giveRoles: (organizationId, userId, roleIds) =>
        call(api.organizations.assignMemberRoles(organizationId, userId, { role_ids: [...roleIds] })),
      takeRole: (organizationId, userId, roleId) =>
        call(api.organizations.unassignMemberRole(organizationId, userId, roleId)),
    };

    this.branding = {
      get: () => call(api.branding.get()),
      update: (changes) => call(api.branding.update(changes)),
      logo: async () => {
        const image = await call(api.branding.getLogo());

        return { type: image.type || "application/octet-stream", bytes: await image.arrayBuffer() };
      },
      // The image is sent as it is, with its own type: Clavia decides what it is from its content.
      setLogo: (logo) => call(api.branding.setLogo(new Blob([logo.bytes], { type: logo.type }))),
      removeLogo: () => call(api.branding.removeLogo()),
      css: () => call(api.branding.getCustomCss()),
      setCss: (css) => call(api.branding.setCustomCss({ css })),
      removeCss: () => call(api.branding.removeCustomCss()),
      organization: (organizationId) => call(api.branding.getOrganization(organizationId)),
      updateOrganization: (organizationId, changes) => call(api.branding.updateOrganization(organizationId, changes)),
      organizationLogo: async (organizationId) => {
        const image = await call(api.branding.getOrganizationLogo(organizationId));

        return { type: image.type || "application/octet-stream", bytes: await image.arrayBuffer() };
      },
      setOrganizationLogo: (organizationId, logo) =>
        call(api.branding.setOrganizationLogo(organizationId, new Blob([logo.bytes], { type: logo.type }))),
      removeOrganizationLogo: (organizationId) => call(api.branding.removeOrganizationLogo(organizationId)),
    };

    this.auditEvents = {
      list: (query) => call(api.audit.listEvents(auditParameters(query))),
    };
  }
}

function listParameters(query: ListQuery | undefined): { page?: number; per_page?: number; q?: string } {
  const search = query?.search?.trim();

  return {
    ...(query?.page === undefined ? {} : { page: query.page }),
    ...(query?.perPage === undefined ? {} : { per_page: query.perPage }),
    ...(search === undefined || search === "" ? {} : { q: search }),
  };
}

/**
 * Only those with these ids: an array, which the SDK's client sends as one `ids` parameter per id (`form`, exploded),
 * never joined with commas, since a client id may hold one.
 */
function idsParameter(query: ByIdsQuery | undefined): { ids?: string[] } {
  return query?.ids === undefined ? {} : { ids: [...query.ids] };
}

/**
 * A list read by ids, where none is asked for: an empty page, without asking Clavia (its page size the one asked for,
 * else Clavia's default, 50). Sent, an empty `ids` would be no parameter at all, and the list would be every one.
 */
function byIds<T>(query: ByIdsQuery | undefined, read: () => Promise<Page<T>>): Promise<Page<T>> {
  if (query?.ids?.length === 0) {
    return Promise.resolve({ items: [], total: 0, page: query.page ?? 1, per_page: query.perPage ?? 50 });
  }

  return read();
}

function tokenPageParameters(query: TokenPageQuery | undefined): { page_size?: number; page_token?: string } {
  return {
    ...(query?.pageSize === undefined ? {} : { page_size: query.pageSize }),
    ...(query?.pageToken === undefined || query.pageToken === "" ? {} : { page_token: query.pageToken }),
  };
}

function auditParameters(query: AuditQuery | undefined) {
  if (query === undefined) {
    return {};
  }

  return {
    ...(query.page === undefined ? {} : { page: query.page }),
    ...(query.perPage === undefined ? {} : { per_page: query.perPage }),
    ...(query.types === undefined || query.types.length === 0 ? {} : { type: query.types.join(",") }),
    ...(query.actorUserId === undefined ? {} : { actor_user_id: query.actorUserId }),
    ...(query.clientId === undefined ? {} : { client_id: query.clientId }),
    ...(query.target === undefined ? {} : { target_type: query.target.type, target_id: query.target.id }),
    ...(query.outcome === undefined ? {} : { outcome: query.outcome }),
    ...(query.since === undefined ? {} : { since: query.since.toISOString() }),
    ...(query.until === undefined ? {} : { until: query.until.toISOString() }),
    ...(query.amr === undefined ? {} : { amr: query.amr }),
  };
}

/** The SDK's answer, or its refusal as the dashboard's {@link ManagementError}; `conflict` says what a 409 means. */
async function call<T>(request: Promise<T>, conflict: ConflictMeaning = "conflict"): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (error instanceof CoreManagementError) {
      throw managementError(error, conflict);
    }
    throw error;
  }
}
