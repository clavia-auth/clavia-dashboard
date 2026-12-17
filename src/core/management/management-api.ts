import type {
  AccessEvaluation,
  AuditEvent,
  AuthorizationModelPage,
  Branding,
  BrandingUpdate,
  AuditOutcome,
  AuditTargetType,
  AuthenticationMethod,
  Client,
  ClientRegistrationAccess,
  ClientRegistrationPolicy,
  ClientCreate,
  ClientUpdate,
  ClientGrant,
  ClientWithSecret,
  Connection,
  CreatedTenant,
  CustomCss,
  CustomDomain,
  CustomDomainCreate,
  ConnectionCreate,
  ConnectionUpdate,
  EffectivePermission,
  Identity,
  ListedRole,
  InitialAccessToken,
  InitialAccessTokenCreate,
  InitialAccessTokenState,
  IssuedInitialAccessToken,
  OperatorAccessDecision,
  Organization,
  OrganizationBranding,
  OrganizationBrandingUpdate,
  OrganizationCreate,
  OrganizationUpdate,
  Page,
  PasswordLinkSent,
  PasswordScreening,
  RelationshipPage,
  ResourceServer,
  ResourceServerAuthorization,
  ResourceServerAuthorizationUpdate,
  ResourceServerCreate,
  ResourceServerUpdate,
  ProvisioningToken,
  ProvisioningTokenCreate,
  IssuedProvisioningToken,
  Role,
  RoleCreate,
  RoleUpdate,
  Tenant,
  TenantCreate,
  TenantKeys,
  TenantKeysUpdate,
  TenantUpdate,
  RoleWithPermissions,
  SamlKey,
  SamlKeyRotation,
  SigningKey,
  SigningKeyRevocationPreview,
  SigningKeyRotation,
  EncryptionKey,
  EncryptionKeyRotation,
  User,
  UserConsent,
  UserCreate,
  UserPasskey,
  UserSession,
  UserUpdate,
  Webhook,
  WebhookCreate,
  WebhookDelivery,
  WebhookUpdate,
  WebhookWithSecret,
} from "@/core/management/schemas";

/**
 * The Management API, as the dashboard uses it — one method per operation of the
 * contract, grouped by resource, every one on behalf of the signed-in operator.
 *
 * Every method throws a {@link ManagementError} when the API refuses; a value returned
 * is what the API answered, never a guess.
 */
export interface ManagementApi {
  readonly users: UsersApi;
  readonly clients: ClientsApi;
  readonly resourceServers: ResourceServersApi;
  readonly clientGrants: ClientGrantsApi;
  /**
   * What applications may carry on an API when they act for a person, read once the API's `user_access` is `granted`:
   * the same shape and rules as client grants, under `/user-grants` (Clavia's `docs/design/user-grants.md`).
   */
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
}

/** A page of a list: 1-based, at most 100 items, and a literal search where the API takes one. */
export type ListQuery = Readonly<{ page?: number; perPage?: number; search?: string }>;

/**
 * A page of a list that also reads several by id (Clavia 0.16, clavia-auth/clavia#453): only those with these ids, at
 * most 100, each in its kind's form; an id naming nothing is left out. The other parameters still apply, so ask for a
 * page as large as the ids.
 */
export type ByIdsQuery = ListQuery & Readonly<{ ids?: readonly string[] }>;

/**
 * The users list's filters; they combine. `createdSince` keeps the accounts created from that instant, included: the
 * `total` of a page of one is how many joined since then.
 */
export type UserListQuery = ByIdsQuery & Readonly<{ createdSince?: Date }>;

export interface UsersApi {
  list(query?: UserListQuery): Promise<Page<User>>;
  get(userId: string): Promise<User>;
  create(user: UserCreate): Promise<User>;
  update(userId: string, changes: UserUpdate): Promise<User>;
  delete(userId: string): Promise<void>;
  resetMfa(userId: string): Promise<void>;
  /** Mail the user a link to choose a password: an invitation or a reset, as the API words it. */
  sendPasswordLink(userId: string): Promise<PasswordLinkSent>;
  /** The account's passkeys, oldest first: never a credential id or key. */
  passkeys(userId: string): Promise<UserPasskey[]>;
  removePasskey(userId: string, passkeyId: string): Promise<void>;
  sessions(userId: string): Promise<UserSession[]>;
  endSessions(userId: string): Promise<void>;
  endSession(userId: string, sid: string): Promise<void>;
  consents(userId: string): Promise<UserConsent[]>;
  withdrawConsent(userId: string, clientId: string): Promise<void>;
  identities(userId: string): Promise<Identity[]>;
  unlinkIdentity(userId: string, connection: string): Promise<void>;
  roles(userId: string): Promise<Role[]>;
  replaceRoles(userId: string, roleIds: readonly string[]): Promise<Role[]>;
  /**
   * What the person may do, permission by permission and the roles granting each; with `organizationId`, within that
   * organization (Clavia 0.19): the roles given there counted beside those held everywhere.
   */
  permissions(userId: string, organizationId?: string): Promise<EffectivePermission[]>;
  /** The organizations they belong to, by name. */
  organizations(userId: string): Promise<Organization[]>;
}

/**
 * An application's logo on its sign-in pages, as Clavia keeps it: a PNG, JPEG or WebP image, its media type
 * the one Clavia recognised it as.
 */
export interface ClientLogo {
  readonly type: string;
  readonly bytes: ArrayBuffer;
}

/** A page of clients: `registration` keeps only those that registered themselves that way. */
export type ClientListQuery = ByIdsQuery & Readonly<{ registration?: ClientRegistrationAccess }>;

export interface ClientsApi {
  list(query?: ClientListQuery): Promise<Page<Client>>;
  get(clientId: string): Promise<Client>;
  create(client: ClientCreate): Promise<ClientWithSecret>;
  /** Only the fields given change; `changed` when the client changed while this change was made. */
  update(clientId: string, changes: ClientUpdate): Promise<Client>;
  delete(clientId: string): Promise<void>;
  rotateSecret(clientId: string): Promise<ClientWithSecret>;
  replaceConnections(clientId: string, connections: readonly string[]): Promise<string[]>;
  /** The logo its sign-in pages show; `not_found` when it has none. */
  logo(clientId: string): Promise<ClientLogo>;
  /** Put this image in place of its logo: Clavia reads what it is from its content, and refuses the rest. */
  setLogo(clientId: string, logo: ClientLogo): Promise<void>;
  /** The sign-in pages show Clavia's logo again; `not_found` when it had none. */
  removeLogo(clientId: string): Promise<void>;
}

export interface ResourceServersApi {
  list(query?: ListQuery): Promise<Page<ResourceServer>>;
  get(resourceServerId: string): Promise<ResourceServer>;
  create(resourceServer: ResourceServerCreate): Promise<ResourceServer>;
  update(resourceServerId: string, changes: ResourceServerUpdate): Promise<ResourceServer>;
  delete(resourceServerId: string): Promise<void>;
}

/**
 * What machine applications may ask APIs for, as themselves, from either side, oldest first. Writing needs a person's
 * token, which the operator's is: Clavia refuses a machine's (`forbidden`, with no scope to name) and any system API
 * (`conflict`, naming the shell command).
 */
export interface ClientGrantsApi {
  /** An application's grants, one per API, system APIs included. */
  ofClient(clientId: string, query?: Omit<ListQuery, "search">): Promise<Page<ClientGrant>>;
  /** The grants on an API, one per application. */
  onApi(resourceServerId: string, query?: Omit<ListQuery, "search">): Promise<Page<ClientGrant>>;
  /**
   * Replace what the application holds on the API: fewer scopes take the others away, and `[]` keeps it bound with
   * nothing. Narrowing revokes the tokens it holds there.
   */
  set(clientId: string, resourceServerId: string, scopes: readonly string[]): Promise<ClientGrant>;
  /** The application may no longer ask the API for anything; its tokens there are revoked. `not_found` without one. */
  remove(clientId: string, resourceServerId: string): Promise<void>;
}

/** A page of what the decision engine pages by token: the previous page's `next_page_token`. */
export type TokenPageQuery = Readonly<{ pageSize?: number; pageToken?: string }>;

/**
 * An API's fine-grained authorization, by the API's id: its settings, the versions of its model,
 * the relationships in its store and a decision tried there. Everything but the settings is read
 * from the decision engine, whether authorization is on or off, and answers `not_found` when the
 * API has no store, `conflict` when the server names no engine, `service_unavailable` when the
 * engine does not answer.
 */
export interface AuthorizationApi {
  /** The settings and the model in force; `not_found` when it was never set up, or its store deleted. */
  get(resourceServerId: string): Promise<ResourceServerAuthorization>;
  /** Turn it on, or change it: a model that differs from the one in force becomes a new version. */
  put(resourceServerId: string, settings: ResourceServerAuthorizationUpdate): Promise<ResourceServerAuthorization>;
  /** Turn it off. The store, its model and its relationships are kept for when it is turned on again. */
  turnOff(resourceServerId: string): Promise<void>;
  /** Delete the store and every relationship in it, for good. */
  deleteStore(resourceServerId: string): Promise<void>;
  /** The model's versions, newest first, the one in force marked. */
  models(resourceServerId: string, query?: TokenPageQuery): Promise<AuthorizationModelPage>;
  /** The relationships written on one of the API's own objects (`type:id`), as written. */
  relationships(resourceServerId: string, object: string, query?: TokenPageQuery): Promise<RelationshipPage>;
  /**
   * The decision the API's own clients would get, a denial always saying which kind it is, and the version of the
   * model it was asked against (`context.model_id`).
   */
  evaluate(resourceServerId: string, question: AccessEvaluation): Promise<OperatorAccessDecision>;
}

/**
 * The keys tokens are signed with: never key material, only what identifies each key, its place in the
 * rotation (next, active, retired, revoked) and its certificate. Every operation answers a `conflict` where
 * the keys live at another provider and are rotated there.
 */
export interface SigningKeysApi {
  /** The next key, the active key, then the retired and revoked ones, newest first. */
  list(): Promise<SigningKey[]>;
  /**
   * The next key signs from now on, the one it replaces stays published for the grace period, and a new next
   * key is made. With `revoke`, a fresh key signs instead, and the active and next keys are revoked at once
   * (`delete:signing_keys` as well).
   */
  rotate(options?: { revoke?: boolean }): Promise<SigningKeyRotation>;
  /** A next key, for a server that has none; a `conflict` when there is one. */
  prepareNext(): Promise<SigningKey>;
  /** Revokes a retired key at once (`delete:signing_keys`); a `conflict` for the active or the next key. */
  revoke(kid: string): Promise<SigningKey>;
  /**
   * How many live access tokens revoking the key now would revoke, revoked by nobody: for a retired key, what
   * `revoke` would; for the active key, what rotating and revoking would. A next or revoked key counts nothing;
   * `not_found` for an unknown `kid`.
   */
  previewRevocation(kid: string): Promise<SigningKeyRevocationPreview>;
}

/**
 * This server's own keys as a SAML service provider: certificates, never key material. Both
 * operations answer a `conflict` where the keys live in a KMS and are rotated there.
 */
export interface SamlKeysApi {
  /** The current pair, the next one if a rotation is under way, and the retired ones still kept. */
  list(): Promise<SamlKey[]>;
  /** One step of the rollover: generate, introduce a next pair, wait, or promote it. */
  rotate(): Promise<SamlKeyRotation>;
}

/**
 * The keys clients encrypt their authorization requests to (Clavia 0.13.0, RFC 9101 §6.1), published with `use: enc`
 * beside the signing keys and rotated apart from them. Each answers a `conflict` where a KMS holds them.
 */
export interface EncryptionKeysApi {
  /** The next key, the active key, then the retired ones, newest first. */
  list(): Promise<EncryptionKey[]>;
  /** The next key takes over; the one it replaces leaves the key set and still decrypts for its grace. */
  rotate(): Promise<EncryptionKeyRotation>;
  /** A next key, for a server that has none; a `conflict` when there is one. */
  prepareNext(): Promise<EncryptionKey>;
}

/**
 * What lets software register itself as a client (RFC 7591): a token an operator hands to a
 * partner, good for a number of registrations until a date. Its value is shown once, when it is
 * issued, and never read again.
 */
export interface InitialAccessTokensApi {
  /** Newest first; the description is what a search matches, `state` keeps those in it now. Never a token's value. */
  list(query?: ListQuery & { state?: InitialAccessTokenState }): Promise<Page<InitialAccessToken>>;
  /** How registration is open on the server, and how long unused registrations are kept: its settings, read only. */
  policy(): Promise<ClientRegistrationPolicy>;
  issue(token: InitialAccessTokenCreate): Promise<IssuedInitialAccessToken>;
  /** Stop it registering more. The clients it registered keep working. */
  revoke(tokenId: string): Promise<void>;
}

/**
 * What lets a directory (Entra ID, Okta) provision a connection's accounts through SCIM: a bearer
 * token an operator hands to it. Its value, and the base URL to give the directory, are shown once,
 * when it is issued, and never read again.
 */
export interface ProvisioningTokensApi {
  /** Newest first; `connection` keeps one connection's tokens. Never a token's value. */
  list(query?: ListQuery & { connection?: string }): Promise<Page<ProvisioningToken>>;
  issue(token: ProvisioningTokenCreate): Promise<IssuedProvisioningToken>;
  /** The directory holding it reaches SCIM no more, at once. The accounts it provisioned stay. */
  revoke(tokenId: string): Promise<void>;
}

/**
 * The endpoints audit events are sent to, signed per Standard Webhooks. A secret is shown once, by
 * `create` and `rotateSecret`, and never read again. Registering, changing where one points or
 * what it hears, testing it and reading its log also need `read:audit_events`.
 */
export interface WebhooksApi {
  /** Oldest first; at most twenty, so never paged. */
  list(): Promise<Webhook[]>;
  get(webhookId: string): Promise<Webhook>;
  create(webhook: WebhookCreate): Promise<WebhookWithSecret>;
  update(webhookId: string, changes: WebhookUpdate): Promise<Webhook>;
  delete(webhookId: string): Promise<void>;
  /** A new secret; the previous one keeps signing beside it for 24 hours. */
  rotateSecret(webhookId: string): Promise<WebhookWithSecret>;
  /** Queue a `webhook.tested` event for this endpoint alone; it is sent within the minute. */
  test(webhookId: string): Promise<void>;
  /** Newest first, kept seven days after they end. Never a body. */
  deliveries(webhookId: string, query?: Omit<ListQuery, "search">): Promise<Page<WebhookDelivery>>;
}

/**
 * The tenants of this instance, on the system tenant's Management API alone (anywhere else Clavia answers `404`).
 * Newest first, the system tenant included; the search reads the slug and the name.
 */
export interface TenantsApi {
  list(query?: ByIdsQuery): Promise<Page<Tenant>>;
  get(tenantId: string): Promise<Tenant>;
  /** Its bootstrap client's secret is in this answer alone. A slug another tenant has is `conflict`. */
  create(tenant: TenantCreate): Promise<CreatedTenant>;
  /** Renames it: the slug never changes. */
  update(tenantId: string, changes: TenantUpdate): Promise<Tenant>;
  /** The tenant and everything of it; the system tenant is refused (`conflict`). */
  delete(tenantId: string): Promise<void>;
  /** Its keys at the instance's provider, by usage; null where its own keys are used. */
  keys(tenantId: string): Promise<TenantKeys>;
  /**
   * Name its keys at the provider, for the usages given: each new reference is checked there first (`invalid` at its
   * member). `conflict` for the system tenant, a usage whose backend keeps keys in the database, or a key the system
   * tenant or another tenant holds. A usage at the provider stays there.
   */
  setKeys(tenantId: string, keys: TenantKeysUpdate): Promise<TenantKeys>;
}

/**
 * The tenant's custom domains (Clavia 0.21): hosts of its own its sign-in pages are served on, each proven by a `TXT`
 * record. Every tenant's Management API has them; with custom domains off on the server, adding or verifying one is
 * `conflict`.
 */
export interface CustomDomainsApi {
  /** Every one, whatever its status, by name: twenty at most, so never paged. */
  list(): Promise<CustomDomain[]>;
  get(customDomainId: string): Promise<CustomDomain>;
  /**
   * Added `pending`, serving nothing; the answer names the record to publish. `conflict` when custom domains are off,
   * the tenant has it already, another tenant's domain of that name serves, or the tenant holds twenty.
   */
  create(domain: CustomDomainCreate): Promise<CustomDomain>;
  /** Look for its record now: `verified` once found; `conflict` when it is not found (or custom domains are off). */
  verify(customDomainId: string): Promise<CustomDomain>;
  /** It stops serving at once. */
  delete(customDomainId: string): Promise<void>;
}

/**
 * The tenant's organizations (Clavia 0.19): its companies, their members, and roles given within one, which count only
 * when a request names it. Newest first; the search reads the name and the display name.
 */
export interface OrganizationsApi {
  list(query?: ListQuery): Promise<Page<Organization>>;
  get(organizationId: string): Promise<Organization>;
  /** A name the tenant has already is `conflict`. */
  create(organization: OrganizationCreate): Promise<Organization>;
  /** Only the fields given change; `metadata` is replaced whole. */
  update(organizationId: string, changes: OrganizationUpdate): Promise<Organization>;
  /** It and every membership of it; its people stay, as accounts of the tenant. */
  delete(organizationId: string): Promise<void>;
  members(organizationId: string, query?: Omit<ListQuery, "search">): Promise<Page<User>>;
  /** Each becomes a member; one already a member stays one. */
  addMembers(organizationId: string, userIds: readonly string[]): Promise<void>;
  /** They leave it, and the roles given them within it go too. */
  removeMember(organizationId: string, userId: string): Promise<void>;
  /** The roles given the member within the organization. */
  memberRoles(organizationId: string, userId: string): Promise<Role[]>;
  /** On top of those held within it already. */
  giveRoles(organizationId: string, userId: string, roleIds: readonly string[]): Promise<void>;
  takeRole(organizationId: string, userId: string, roleId: string): Promise<void>;
}

/**
 * The tenant's look on its sign-in pages (Clavia 0.20). Every value is optional, null falling back to Clavia's; a page
 * background the pages' text would not read on is `invalid` at its member.
 */
export interface BrandingApi {
  get(): Promise<Branding>;
  /** Only the values given change; null clears one, and a scheme of the page background left out is kept. */
  update(changes: BrandingUpdate): Promise<Branding>;
  /** Its logo; `not_found` when it has none. */
  logo(): Promise<ClientLogo>;
  /** Put this image in place of its logo: Clavia reads what it is from its content, and refuses the rest. */
  setLogo(logo: ClientLogo): Promise<void>;
  removeLogo(): Promise<void>;
  /** Its own stylesheet, as kept; `not_found` when it has none. */
  css(): Promise<CustomCss>;
  /** Parsed and held to Clavia's allowlist: refused (`invalid`), each fault at `/css` with its `line`; else kept. */
  setCss(css: string): Promise<CustomCss>;
  removeCss(): Promise<void>;
  /** An organization's look, over the tenant's: its colour, backgrounds and logo; its name is its display name. */
  organization(organizationId: string): Promise<OrganizationBranding>;
  /** Only the values given change; null clears one, falling back to the tenant's. */
  updateOrganization(organizationId: string, changes: OrganizationBrandingUpdate): Promise<OrganizationBranding>;
  /** Its logo; `not_found` when it has none. */
  organizationLogo(organizationId: string): Promise<ClientLogo>;
  setOrganizationLogo(organizationId: string, logo: ClientLogo): Promise<void>;
  removeOrganizationLogo(organizationId: string): Promise<void>;
}

/** A page of roles: `resourceServer` keeps those granting at least one permission on that API, by its id. */
export type RoleListQuery = ByIdsQuery & Readonly<{ resourceServer?: string }>;

/** Roles, each with how many people hold it (`user_count`, the list and a role alike). */
export interface RolesApi {
  list(query?: RoleListQuery): Promise<Page<ListedRole>>;
  get(roleId: string): Promise<RoleWithPermissions>;
  create(role: RoleCreate): Promise<RoleWithPermissions>;
  update(roleId: string, changes: RoleUpdate): Promise<RoleWithPermissions>;
  delete(roleId: string): Promise<void>;
  holders(roleId: string, query?: Omit<ListQuery, "search">): Promise<Page<User>>;
  give(roleId: string, userIds: readonly string[]): Promise<void>;
  take(roleId: string, userId: string): Promise<void>;
}

export interface ConnectionsApi {
  list(): Promise<Connection[]>;
  get(name: string): Promise<Connection>;
  create(connection: ConnectionCreate): Promise<Connection>;
  /** Only the fields given change; `changed` when the connection changed while this change was made. */
  update(name: string, changes: ConnectionUpdate): Promise<Connection>;
  delete(name: string): Promise<void>;
  /** Read a SAML connection's metadata URL again, after its identity provider rolled a certificate over. */
  refreshMetadata(name: string): Promise<Connection>;
  /** Whether new passwords chosen in a pool are screened against breached passwords: the server's setting. */
  passwordScreening(): Promise<PasswordScreening>;
}

/**
 * Filters on the audit trail; they combine. `types` are matched as any of them: the contract's types, or one Clavia
 * records before its contract names it (the API takes the filter as a string).
 */
export type AuditQuery = Readonly<{
  page?: number;
  perPage?: number;
  types?: readonly (AuditEvent["type"] | (string & {}))[];
  actorUserId?: string;
  clientId?: string;
  target?: Readonly<{ type: AuditTargetType; id: string }>;
  outcome?: AuditOutcome;
  since?: Date;
  until?: Date;
  /** A method the event's `details.amr` lists: `mfa` keeps the sign-ins completed with a second factor. */
  amr?: AuthenticationMethod;
}>;

export interface AuditEventsApi {
  list(query?: AuditQuery): Promise<Page<AuditEvent>>;
}
