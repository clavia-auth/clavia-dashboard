import type { Route } from "next";

import type { AuditEvent, AuditEventType, AuditTargetType } from "@/core/management/schemas";

/** How an event type is shown: its words, the group the filters list it under, and how much it catches the eye. */
export type EventDescription = Readonly<{ label: string; group: string; tone: Tone }>;

/** The group of a type the dashboard does not know. */
export const OTHER_EVENTS = "Other";

/** The words an operator reads for each kind of event, and how much it should catch the eye. */
const EVENT_TYPES: Readonly<Record<AuditEventType, EventDescription>> = {
  "authentication.succeeded": { label: "Signed in", group: "Sign-in", tone: "neutral" },
  "authentication.failed": { label: "Sign-in refused", group: "Sign-in", tone: "warning" },
  "session.ended": { label: "Session ended", group: "Sign-in", tone: "neutral" },
  "session.stepped_up": { label: "Second factor given", group: "Sign-in", tone: "positive" },
  "mfa.enrolled": { label: "Two-factor turned on", group: "Sign-in", tone: "positive" },
  "mfa.removed": { label: "Two-factor turned off", group: "Sign-in", tone: "warning" },
  "consent.given": { label: "Consent given", group: "Consent", tone: "neutral" },
  "consent.refused": { label: "Consent refused", group: "Consent", tone: "neutral" },
  "consent.withdrawn": { label: "Consent withdrawn", group: "Consent", tone: "neutral" },
  "device.approved": { label: "Device approved", group: "Consent", tone: "neutral" },
  "device.refused": { label: "Device refused", group: "Consent", tone: "neutral" },
  "token.issued": { label: "Token issued", group: "Tokens", tone: "neutral" },
  "token.revoked": { label: "Token revoked", group: "Tokens", tone: "neutral" },
  "token.code_replayed": { label: "Code replayed", group: "Tokens", tone: "danger" },
  "token.refresh_replayed": { label: "Refresh token replayed", group: "Tokens", tone: "danger" },
  "client.created": { label: "Application created", group: "Applications", tone: "positive" },
  "client.updated": { label: "Application changed", group: "Applications", tone: "neutral" },
  "client.deleted": { label: "Application deleted", group: "Applications", tone: "warning" },
  "client.secret_rotated": { label: "Secret rotated", group: "Applications", tone: "warning" },
  "client.granted": { label: "Application granted an API", group: "Applications", tone: "neutral" },
  "client.grant_revoked": { label: "Application's API access removed", group: "Applications", tone: "warning" },
  "user.created": { label: "User created", group: "Users", tone: "positive" },
  "user.updated": { label: "User changed", group: "Users", tone: "neutral" },
  "user.deleted": { label: "User deleted", group: "Users", tone: "warning" },
  "user.identity_unlinked": { label: "Identity unlinked", group: "Users", tone: "neutral" },
  "user.roles_changed": { label: "Roles changed", group: "Users", tone: "neutral" },
  "user.signed_up": { label: "Signed up", group: "Users", tone: "positive" },
  "user.email_verified": { label: "Address verified", group: "Users", tone: "positive" },
  "user.password_reset": { label: "Password reset", group: "Users", tone: "warning" },
  "user.password_link_sent": { label: "Password link sent", group: "Users", tone: "neutral" },
  "user.password_removed": { label: "Password removed, passkeys only", group: "Users", tone: "neutral" },
  "user.exported": { label: "Users exported", group: "Users", tone: "warning" },
  "passkey.registered": { label: "Passkey added", group: "Passkeys", tone: "positive" },
  "passkey.renamed": { label: "Passkey renamed", group: "Passkeys", tone: "neutral" },
  "passkey.removed": { label: "Passkey removed", group: "Passkeys", tone: "warning" },
  "passkey.counter_regressed": { label: "Passkey counter went back", group: "Passkeys", tone: "danger" },
  "role.created": { label: "Role created", group: "Roles", tone: "positive" },
  "role.updated": { label: "Role changed", group: "Roles", tone: "neutral" },
  "role.deleted": { label: "Role deleted", group: "Roles", tone: "warning" },
  "resource_server.created": { label: "API created", group: "APIs", tone: "positive" },
  "resource_server.updated": { label: "API changed", group: "APIs", tone: "neutral" },
  "resource_server.deleted": { label: "API deleted", group: "APIs", tone: "warning" },
  "resource_server.authorization_enabled": { label: "Authorization turned on", group: "APIs", tone: "positive" },
  "resource_server.authorization_disabled": { label: "Authorization turned off", group: "APIs", tone: "warning" },
  "resource_server.authorization_model_written": {
    label: "Authorization model written",
    group: "APIs",
    tone: "neutral",
  },
  "connection.created": { label: "Sign-in method added", group: "Sign-in methods", tone: "positive" },
  "connection.updated": { label: "Sign-in method changed", group: "Sign-in methods", tone: "neutral" },
  "connection.deleted": { label: "Sign-in method deleted", group: "Sign-in methods", tone: "warning" },
  "signing_key.created": { label: "Signing key created", group: "Signing keys", tone: "positive" },
  "signing_key.rotated": { label: "Signing key rotated", group: "Signing keys", tone: "warning" },
  "signing_key.revoked": { label: "Signing key revoked", group: "Signing keys", tone: "danger" },
  "encryption_key.created": { label: "Encryption key created", group: "Encryption keys", tone: "positive" },
  "encryption_key.rotated": { label: "Encryption key rotated", group: "Encryption keys", tone: "warning" },
  "saml_key.generated": { label: "SAML keys generated", group: "SAML keys", tone: "positive" },
  "saml_key.rotated": { label: "SAML keys rotated", group: "SAML keys", tone: "warning" },
  "initial_access_token.issued": {
    label: "Initial access token issued",
    group: "Initial access tokens",
    tone: "positive",
  },
  "initial_access_token.revoked": {
    label: "Initial access token revoked",
    group: "Initial access tokens",
    tone: "warning",
  },
  "provisioning_token.issued": {
    label: "Provisioning token issued",
    group: "Provisioning tokens",
    tone: "positive",
  },
  "provisioning_token.revoked": {
    label: "Provisioning token revoked",
    group: "Provisioning tokens",
    tone: "warning",
  },
  "webhook.created": { label: "Webhook created", group: "Webhooks", tone: "positive" },
  "webhook.updated": { label: "Webhook changed", group: "Webhooks", tone: "neutral" },
  "webhook.deleted": { label: "Webhook deleted", group: "Webhooks", tone: "warning" },
  "webhook.secret_rotated": { label: "Webhook secret rotated", group: "Webhooks", tone: "warning" },
  "webhook.tested": { label: "Webhook tested", group: "Webhooks", tone: "neutral" },
  "webhook.disabled": { label: "Webhook switched off", group: "Webhooks", tone: "danger" },
  "webhook.enabled": { label: "Webhook switched on", group: "Webhooks", tone: "positive" },
  "tenant.created": { label: "Tenant created", group: "Tenants", tone: "positive" },
  "tenant.updated": { label: "Tenant changed", group: "Tenants", tone: "neutral" },
  "tenant.deleted": { label: "Tenant deleted", group: "Tenants", tone: "danger" },
  "organization.created": { label: "Organization created", group: "Organizations", tone: "positive" },
  "organization.updated": { label: "Organization changed", group: "Organizations", tone: "neutral" },
  "organization.deleted": { label: "Organization deleted", group: "Organizations", tone: "danger" },
  "organization.member_added": { label: "Member added", group: "Organizations", tone: "neutral" },
  "organization.member_removed": { label: "Member removed", group: "Organizations", tone: "warning" },
  "branding.updated": { label: "Branding changed", group: "Branding", tone: "neutral" },
  "custom_domain.created": { label: "Custom domain added", group: "Custom domains", tone: "neutral" },
  "custom_domain.verified": { label: "Custom domain verified", group: "Custom domains", tone: "positive" },
  "custom_domain.lapsed": { label: "Custom domain lapsed", group: "Custom domains", tone: "danger" },
  "custom_domain.deleted": { label: "Custom domain deleted", group: "Custom domains", tone: "warning" },
};

export type Tone = "neutral" | "positive" | "warning" | "danger";

/** The periods the audit log offers, by their value in the URL. */
export const PERIODS = { "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" } as const;

export function isPeriod(value: string): value is keyof typeof PERIODS {
  return Object.hasOwn(PERIODS, value);
}

/** Every event type the dashboard knows, in the order the filter lists them. */
export const ALL_EVENT_TYPES = Object.keys(EVENT_TYPES) as AuditEventType[];

export function isEventType(value: string): value is AuditEventType {
  return Object.hasOwn(EVENT_TYPES, value);
}

/**
 * How an event of this type is shown. A type the dashboard does not know, one a newer Clavia records before the
 * contract names it, is shown under its own name, among Other, with a neutral tone: the event is still worth reading,
 * and a page that lists it must not break.
 */
export function describeEvent(type: string): EventDescription {
  return isEventType(type) ? EVENT_TYPES[type] : { label: type, group: OTHER_EVENTS, tone: "neutral" };
}

const TARGET_TYPES: Readonly<Record<AuditTargetType, string>> = {
  user: "User",
  client: "Application",
  resource_server: "API",
  role: "Role",
  connection: "Sign-in method",
  signing_key: "Signing key",
  encryption_key: "Encryption key",
  saml_key: "SAML key",
  initial_access_token: "Initial access token",
  provisioning_token: "Provisioning token",
  webhook: "Webhook",
  tenant: "Tenant",
  organization: "Organization",
  custom_domain: "Custom domain",
};

/** What kind of thing an event's target is, in a word or two; a kind the dashboard does not know by its own name. */
export function targetLabel(type: string): string {
  return Object.hasOwn(TARGET_TYPES, type) ? TARGET_TYPES[type as keyof typeof TARGET_TYPES] : type;
}

/** Every kind of target the contract names, in the order the audit log's filters list them. */
export const AUDIT_TARGET_TYPES = Object.keys(TARGET_TYPES) as AuditTargetType[];

export function isTargetType(value: string): value is AuditTargetType {
  return Object.hasOwn(TARGET_TYPES, value);
}

/**
 * Where an event's target lives in the dashboard. A user, an application, an API, a role, a sign-in method, a webhook,
 * a tenant, a custom domain and an organization have a page of their own; a key, an initial access token and a
 * provisioning token are a row of a list, so the link is to that list (a provisioning token's, its sign-in method's
 * Provisioning tab, when the event names the method). Null for a kind the dashboard does not know.
 */
export function targetHref(type: string, id: string, details: AuditEvent["details"] = {}): Route | null {
  const own = (path: string) => `${path}/${encodeURIComponent(id)}` as Route;
  switch (type) {
    case "user":
      return own("/users");
    case "client":
      return own("/applications");
    case "resource_server":
      return own("/apis");
    case "role":
      return own("/roles");
    case "connection":
      return own("/connections");
    case "webhook":
      return own("/webhooks");
    case "tenant":
      return own("/tenants");
    case "custom_domain":
      return own("/custom-domains");
    case "organization":
      return own("/organizations");
    case "signing_key":
      return "/keys";
    case "encryption_key":
      return "/keys/encryption";
    case "saml_key":
      return "/keys/saml";
    case "initial_access_token":
      return "/self-registration";
    case "provisioning_token": {
      const connection = details.connection;
      return typeof connection === "string" && connection !== ""
        ? (`/connections/${encodeURIComponent(connection)}/provisioning` as Route)
        : null;
    }
    default:
      return null;
  }
}

/** A detail's name as a phrase: `grant_type` → "Grant type". */
export function detailLabel(name: string): string {
  const words = name.replace(/_/g, " ");

  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function detailValue(value: string | number | boolean | string[]): string {
  if (Array.isArray(value)) {
    return value.length === 0 ? "—" : value.join(", ");
  }
  if (typeof value === "boolean") {
    return value ? "yes" : "no";
  }

  return String(value);
}
