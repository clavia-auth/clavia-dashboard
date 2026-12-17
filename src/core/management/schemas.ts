/**
 * The Management API's published language: the resources the dashboard manages, named as the
 * contract names them. The types come from `@clavia-auth/core/management`, generated there from the
 * Management API document of the Clavia release it states (`CONTRACT_RELEASE`); a field the contract
 * adds or removes reaches the type checker when the dashboard moves to a core built from that release.
 */
import type { ManagementSchemas as Schemas } from "@clavia-auth/core/management";

export type Page<T> = { items: T[]; total: number; page: number; per_page: number };

export type User = Schemas["User"];
export type AppMetadata = Schemas["AppMetadata"];
export type UserCreate = Schemas["UserCreate"];
export type UserUpdate = Schemas["UserUpdate"];
export type UserSession = Schemas["UserSession"];
export type UserConsent = Schemas["UserConsent"];
export type UserPasskey = Schemas["UserPasskey"];
export type PasswordLinkSent = Schemas["PasswordLinkSent"];
export type Identity = Schemas["Identity"];
export type EffectivePermission = Schemas["EffectivePermission"];

export type Client = Schemas["Client"];
export type ClientWithSecret = Schemas["ClientWithSecret"];
export type ClientCreate = Schemas["ClientCreate"];
export type ClientUpdate = Schemas["ClientUpdate"];
export type ClientJwk = Schemas["ClientJwk"];
export type ClientJwks = NonNullable<Schemas["ClientJwks"]>;
export type RequestObjectSigningAlg = NonNullable<Schemas["RequestObjectSigningAlg"]>;
export type RequestObjectEncryptionAlg = NonNullable<Schemas["RequestObjectEncryptionAlg"]>;
export type RequestObjectEncryptionEnc = NonNullable<Schemas["RequestObjectEncryptionEnc"]>;
/**
 * How a client that registered itself came in: `protected`, through an initial access token an operator issued;
 * `open`, through nothing (`CLAVIA_CLIENT_REGISTRATION=open`), so nobody has checked it.
 */
export type ClientRegistrationAccess = NonNullable<Client["registration"]>["access"];
export type ClaimMapping = Schemas["ClaimMapping"];
export type ApplicationClaimMapping = Schemas["ApplicationClaimMapping"];
export type ClientType = Schemas["ClientType"];
/**
 * Whether an application's requests name an organization (Clavia 0.19): `deny` (none, the default), `allow` (one may,
 * answered for a member only), `require` (every one does, or the person chooses one after signing in).
 */
export type OrganizationUsage = Schemas["OrganizationUsage"];
export type AuthMethod = Schemas["AuthMethod"];
export type GrantType = Schemas["GrantType"];
export type MfaPolicy = Schemas["MfaPolicy"];
export type AccessTokenFormat = Schemas["AccessTokenFormat"];

export type ResourceServer = Schemas["ResourceServer"];
export type ResourceServerCreate = Schemas["ResourceServerCreate"];
export type ResourceServerUpdate = Schemas["ResourceServerUpdate"];
export type Permission = Schemas["Permission"];
/**
 * What a machine application may ask an API for, as itself (the client credentials grant): one per application and
 * API. Read by anyone holding `read:client_grants`; written by a person with `update:client_grants`, never on a
 * system API (`is_system`), whose grants are written at the shell.
 */
export type ClientGrant = Schemas["ClientGrant"];
export type GrantSubject = ClientGrant["subject_type"];
export type UserAccess = Schemas["UserAccess"];

export type ResourceServerAuthorization = Schemas["ResourceServerAuthorization"];
export type ResourceServerAuthorizationUpdate = Schemas["ResourceServerAuthorizationUpdate"];
export type AuthorizationModel = Schemas["AuthorizationModel"];
export type AuthorizationModelVersion = Schemas["AuthorizationModelVersion"];
export type AuthorizationModelPage = Schemas["AuthorizationModelPage"];
export type AuthorizationEntity = Schemas["AuthorizationEntity"];
export type Relationship = Schemas["Relationship"];
export type RelationshipSubject = Schemas["RelationshipSubject"];
export type RelationshipPage = Schemas["RelationshipPage"];
export type AccessEvaluation = Schemas["AccessEvaluation"];
/** A decision an operator tried: AuthZEN's, its `context` always there, naming the model version that answered. */
export type OperatorAccessDecision = Schemas["OperatorAccessDecision"];
export type DenialReason = NonNullable<OperatorAccessDecision["context"]["reason"]>;

export type Role = Schemas["Role"];
/** A role as the list gives it, with how many people hold it (`user_count`), by hand or through a directory's group. */
export type ListedRole = Schemas["ListedRole"];
export type RoleWithPermissions = Schemas["RoleWithPermissions"];
export type RoleCreate = Schemas["RoleCreate"];
export type RoleUpdate = Schemas["RoleUpdate"];
export type PermissionReference = Schemas["PermissionReference"];

export type Connection = Schemas["Connection"];
export type ConnectionCreate = Schemas["ConnectionCreate"];
export type ConnectionUpdate = Schemas["ConnectionUpdate"];
export type ConnectionStrategy = Schemas["ConnectionStrategy"];
/** Whether a new password chosen in a pool is refused when breached (`CLAVIA_BREACHED_PASSWORD_CHECK`), read only. */
export type PasswordScreening = Schemas["PasswordScreening"];

export type SamlConnection = NonNullable<Schemas["SamlConnection"]>;
export type SamlConnectionCreate = Schemas["SamlConnectionCreate"];
export type SamlKey = Schemas["SamlKey"];
export type SamlKeyRotation = Schemas["SamlKeyRotation"];
export type SigningKey = Schemas["SigningKey"];
export type SigningKeyRotation = Schemas["SigningKeyRotation"];
/**
 * What revoking a signing key now would revoke, revoked by nobody: the live access tokens recorded with its `kid`
 * (`exact`), and those recorded before Clavia kept the `kid`, found by when the key signed (`estimated`).
 */
export type SigningKeyRevocationPreview = Schemas["SigningKeyRevocationPreview"];
export type EncryptionKey = Schemas["EncryptionKey"];
export type EncryptionKeyRotation = Schemas["EncryptionKeyRotation"];

export type InitialAccessToken = Schemas["InitialAccessToken"];
export type InitialAccessTokenCreate = Schemas["InitialAccessTokenCreate"];
export type IssuedInitialAccessToken = Schemas["IssuedInitialAccessToken"];
export type InitialAccessTokenState = Schemas["InitialAccessTokenState"];
/**
 * How clients may register themselves (`CLAVIA_CLIENT_REGISTRATION`), and how many days the daily purge keeps those
 * never used: the deployment's settings, read only.
 */
export type ClientRegistrationPolicy = Schemas["ClientRegistrationPolicy"];
export type ClientRegistrationMode = ClientRegistrationPolicy["mode"];
export type ProvisioningToken = Schemas["ProvisioningToken"];
export type ProvisioningTokenCreate = Schemas["ProvisioningTokenCreate"];
export type IssuedProvisioningToken = Schemas["IssuedProvisioningToken"];
export type ProvisioningTokenState = Schemas["ProvisioningTokenState"];
export type ProvisioningSubjectAttribute = Schemas["ProvisioningSubjectAttribute"];

export type AuditEvent = Schemas["AuditEvent"];
export type AuditEventType = AuditEvent["type"];

export type Webhook = Schemas["Webhook"];
export type WebhookWithSecret = Schemas["WebhookWithSecret"];
export type WebhookCreate = Schemas["WebhookCreate"];
export type WebhookUpdate = Schemas["WebhookUpdate"];
export type WebhookDelivery = Schemas["WebhookDelivery"];
export type AuditOutcome = Schemas["AuditOutcome"];
export type AuditTargetType = Schemas["AuditTargetType"];
/** How a person signed in (RFC 8176), as an event's `details.amr` lists it and the audit trail filters on it. */
export type AuthenticationMethod = Schemas["AuthenticationMethod"];

/**
 * A tenant of this instance (Clavia 0.17, clavia-auth/clavia#488): an identity provider of its own, managed from the
 * system tenant's Management API only. The system tenant has no slug, and is never deleted.
 */
export type Tenant = Schemas["Tenant"];
export type TenantCreate = Schemas["TenantCreate"];
export type TenantUpdate = Schemas["TenantUpdate"];
/** A tenant just made: with its bootstrap client's secret, given once, and how its administrator's invitation went. */
export type CreatedTenant = Schemas["CreatedTenant"];
export type TenantInvitation = CreatedTenant["invitation"];
/**
 * Which of a tenant's keys its operators named at the instance's key management service (Clavia 0.21), by usage: each
 * the references of its active key, its next one and the retired ones still published; null where the tenant's own
 * keys, in Clavia's database, are used.
 */
export type TenantKeys = Schemas["TenantKeys"];
export type TenantKeysUpdate = Schemas["TenantKeysUpdate"];
export type KeyReferences = NonNullable<Schemas["KeyReferences"]>;

export type Problem = Schemas["Problem"];

export { MANAGEMENT_SCOPES, type ManagementScope } from "@clavia-auth/core/management";

/**
 * A host of the tenant's own its sign-in pages are served on (Clavia 0.21): `pending` until its `TXT` record is found,
 * `verified` while it serves, `lapsed` once its record stayed missing a week.
 */
export type CustomDomain = Schemas["CustomDomain"];
export type CustomDomainCreate = Schemas["CustomDomainCreate"];
export type CustomDomainStatus = CustomDomain["status"];

/**
 * A tenant's company (Clavia 0.19): an id `org_…` that never changes, a name (a lower-case label, unique in the tenant),
 * a display name and metadata only operators write; its members are accounts of the tenant.
 */
export type Organization = Schemas["Organization"];
export type OrganizationCreate = Schemas["OrganizationCreate"];
export type OrganizationUpdate = Schemas["OrganizationUpdate"];

/**
 * A tenant's look on its sign-in pages (Clavia 0.20): a display name above the heading, an accent colour, a page
 * background per colour scheme, a logo and a stylesheet of its own, each optional, each falling back to Clavia's.
 */
export type Branding = Schemas["Branding"];
export type BrandingUpdate = Schemas["BrandingUpdate"];
/** The tenant's own stylesheet, as Clavia keeps it: written out from its parse, never as sent. */
export type CustomCss = Schemas["CustomCss"];
/**
 * An organization's look (Clavia 0.20): its colour, a page background per scheme and a logo, worn over the tenant's and
 * the application's by a request naming it; its name is its display name, never set here.
 */
export type OrganizationBranding = Schemas["OrganizationBranding"];
export type OrganizationBrandingUpdate = Schemas["OrganizationBrandingUpdate"];
