import type { AuditEventType } from "@/core/management/schemas";

/**
 * A kind of event the audit log's Event filter offers above the single types: what an operator looks for ("the
 * refusals", "what changed in the settings") rather than one of sixty types. Clavia's list takes several types at once
 * (`type`, comma-separated, at most 1024 characters), so a kind is applied by Clavia, never on one page in the browser.
 * Kinds may overlap: a refused sign-in is a sign-in and a refusal.
 */
export type EventCategory = Readonly<{ key: string; label: string; types: readonly AuditEventType[] }>;

export const EVENT_CATEGORIES: readonly EventCategory[] = [
  {
    key: "sign-ins",
    label: "Sign-ins",
    types: ["authentication.succeeded", "authentication.failed", "session.stepped_up", "session.ended"],
  },
  {
    key: "refusals",
    label: "Refusals",
    types: [
      "authentication.failed",
      "consent.refused",
      "device.refused",
      "token.code_replayed",
      "token.refresh_replayed",
      "passkey.counter_regressed",
    ],
  },
  { key: "tokens", label: "Tokens issued", types: ["token.issued"] },
  {
    key: "consents",
    label: "Consents",
    types: ["consent.given", "consent.refused", "consent.withdrawn", "device.approved", "device.refused"],
  },
  {
    key: "people",
    label: "Changes to people",
    types: [
      "user.created",
      "user.updated",
      "user.deleted",
      "user.identity_unlinked",
      "user.roles_changed",
      "user.signed_up",
      "user.email_verified",
      "user.password_reset",
      "user.password_link_sent",
      "user.password_removed",
      "user.exported",
      "mfa.enrolled",
      "mfa.removed",
      "passkey.registered",
      "passkey.renamed",
      "passkey.removed",
      "organization.created",
      "organization.updated",
      "organization.deleted",
      "organization.member_added",
      "organization.member_removed",
    ],
  },
  {
    key: "applications",
    label: "Changes to applications",
    types: [
      "client.created",
      "client.updated",
      "client.deleted",
      "client.secret_rotated",
      "client.granted",
      "client.grant_revoked",
    ],
  },
  {
    key: "settings",
    label: "Changes to settings",
    types: [
      "resource_server.created",
      "resource_server.updated",
      "resource_server.deleted",
      "resource_server.authorization_enabled",
      "resource_server.authorization_disabled",
      "resource_server.authorization_model_written",
      "role.created",
      "role.updated",
      "role.deleted",
      "connection.created",
      "connection.updated",
      "connection.deleted",
      "initial_access_token.issued",
      "initial_access_token.revoked",
      "provisioning_token.issued",
      "provisioning_token.revoked",
      "webhook.created",
      "webhook.updated",
      "webhook.deleted",
      "webhook.secret_rotated",
      "webhook.tested",
      "webhook.disabled",
      "tenant.created",
      "tenant.updated",
      "tenant.deleted",
      "branding.updated",
      "custom_domain.created",
      "custom_domain.verified",
      "custom_domain.lapsed",
      "custom_domain.deleted",
    ],
  },
  {
    key: "keys",
    label: "Keys",
    types: [
      "signing_key.created",
      "signing_key.rotated",
      "signing_key.revoked",
      "encryption_key.created",
      "encryption_key.rotated",
      "saml_key.generated",
      "saml_key.rotated",
    ],
  },
];

/** The kind of event an address names (`?event=`), if it is one the filter offers. */
export function eventCategory(key: string | undefined): EventCategory | undefined {
  return key === undefined ? undefined : EVENT_CATEGORIES.find((category) => category.key === key);
}
