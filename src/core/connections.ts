import type { Client, Connection, ConnectionStrategy, ProvisioningToken } from "@/core/management/schemas";

/**
 * What the sign-in methods' pages say of a connection, its provisioning tokens and its identity provider's
 * certificates, from what Clavia's Management API gives: the one word for each state, the same on every page.
 */

/** The kinds, as the list and a method's page name them. */
export const KIND_LABELS: Readonly<Record<ConnectionStrategy, string>> = {
  database: "Password pool",
  social: "Social",
  passwordless: "Passwordless",
  oidc: "OpenID Connect",
  saml: "SAML",
};

export function isKind(value: string): value is ConnectionStrategy {
  return Object.hasOwn(KIND_LABELS, value);
}

export type MethodState = "on" | "off" | "needs-setup";

/** The one word for each state of a sign-in method. */
export const METHOD_STATE_LABELS: Readonly<Record<MethodState, string>> = {
  on: "On",
  off: "Off",
  "needs-setup": "Needs setup",
};

/**
 * A sign-in method's state. Switched off, it is Off whatever else is true: nobody signs in through it. Switched on
 * but unable to work (`usable` false: a social provider without the deployment's credentials, the email one without
 * mail, an OpenID Connect one whose secret no longer decrypts), it Needs setup. Otherwise the sign-in pages offer it.
 */
export function methodState(connection: Pick<Connection, "is_enabled" | "usable">): MethodState {
  if (!connection.is_enabled) return "off";

  return connection.usable ? "on" : "needs-setup";
}

/**
 * Whether Clavia keeps it whatever an operator does: the default pool, the social providers and the email one are
 * switched on and off, never created or deleted.
 */
export function isBuiltIn(connection: Pick<Connection, "name" | "strategy">): boolean {
  return connection.strategy === "social" || connection.strategy === "passwordless" || connection.name === "password";
}

/** Whether a directory can provision its accounts through SCIM: a pool, an OpenID Connect or a SAML connection. */
export function isProvisionable(strategy: ConnectionStrategy): boolean {
  return strategy === "database" || strategy === "oidc" || strategy === "saml";
}

/** An OpenID Connect or SAML connection: another provider signs people in, and a subject names them. */
export function isEnterprise(strategy: ConnectionStrategy): boolean {
  return strategy === "oidc" || strategy === "saml";
}

/**
 * The applications whose own list offers the sign-in method, by name. A third-party application has no list: it
 * offers the domain sign-in methods, which the page says apart.
 */
export function applicationsOffering(
  clients: readonly Pick<Client, "client_id" | "name" | "connections">[],
  connection: string,
): { id: string; name: string }[] {
  return clients
    .filter((client) => client.connections.includes(connection))
    .map((client) => ({ id: client.client_id, name: client.name }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
}

/** "No application", "1 application", "3 applications". */
export function applicationCount(count: number): string {
  if (count === 0) return "No application";

  return count === 1 ? "1 application" : `${count.toLocaleString("en")} applications`;
}

/**
 * What stops when a sign-in method is switched off: sign-in through it, in the applications that offer it, by name
 * when the operator may read them (`applications` null otherwise), and in every third-party one for a domain method.
 */
export function switchedOffStops(displayName: string, applications: readonly string[] | null, domain: boolean): string {
  const third = domain ? ", and in every third-party application" : "";
  if (applications === null) return `Sign-in through ${displayName}, in every application that offers it${third}.`;
  if (applications.length === 0) {
    return domain
      ? `Sign-in through ${displayName} in every third-party application. None of your own applications offers it.`
      : `Nothing yet: no application offers ${displayName}.`;
  }

  return `Sign-in through ${displayName}, in ${applications.join(", ")}${third}.`;
}

const DAY = 24 * 3600 * 1000;

/** Whole days from now until an instant, rounded up so "in 1 day" is never already past; 0 once it is. */
export function daysUntil(at: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(at).getTime() - now) / DAY));
}

/** "today", "tomorrow", "in 9 days". */
export function inDays(days: number): string {
  if (days === 0) return "today";

  return days === 1 ? "tomorrow" : `in ${days} days`;
}

export type TokenState = "active" | "expires-soon" | "expired" | "revoked";

export const TOKEN_STATE_LABELS: Readonly<Record<TokenState, string>> = {
  active: "Active",
  "expires-soon": "Expires soon",
  expired: "Expired",
  revoked: "Revoked",
};

/**
 * A provisioning token's one state. Clavia says whether it is active, expired or revoked, and flags an active one
 * within thirty days of its expiry (`expiring_soon`): that one Expires soon, so the next is issued in time.
 */
export function tokenState(token: Pick<ProvisioningToken, "state" | "expiring_soon">): TokenState {
  if (token.state !== "active") return token.state;

  return token.expiring_soon ? "expires-soon" : "active";
}

/**
 * The active token that runs out first among those Clavia flags as expiring within thirty days, with the days it
 * has left: what the Provisioning tab warns about. Null when none is.
 */
export function expiringToken<T extends Pick<ProvisioningToken, "state" | "expiring_soon" | "expires_at">>(
  tokens: readonly T[],
  now: number,
): { token: T; days: number } | null {
  const soonest = tokens
    .filter((token) => tokenState(token) === "expires-soon")
    .sort((a, b) => new Date(a.expires_at).getTime() - new Date(b.expires_at).getTime())[0];

  return soonest === undefined ? null : { token: soonest, days: daysUntil(soonest.expires_at, now) };
}

/** Within this many days, a certificate's expiry is flagged. */
export const CERTIFICATE_WARNING_DAYS = 30;

const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "14 March 2028". */
export function formatDate(at: string): string {
  return longDate.format(new Date(at));
}

export type CertificateExpiry =
  | { kind: "unstated" }
  | { kind: "later"; label: string }
  | { kind: "soon"; label: string }
  | { kind: "expired"; label: string };

/**
 * What an identity provider's signing certificate says of its expiry. Clavia pins the key and never enforces the
 * date, but a provider usually rolls its certificate over near it, so within thirty days, or past it, it is flagged:
 * the metadata wants refreshing once the provider has.
 */
export function certificateExpiry(notAfter: string | null, now: number): CertificateExpiry {
  if (notAfter === null) return { kind: "unstated" };
  if (new Date(notAfter).getTime() <= now) return { kind: "expired", label: `Expired ${formatDate(notAfter)}` };
  const days = daysUntil(notAfter, now);
  if (days <= CERTIFICATE_WARNING_DAYS) {
    const when = inDays(days);

    return { kind: "soon", label: when.charAt(0).toUpperCase() + when.slice(1) };
  }

  return { kind: "later", label: formatDate(notAfter) };
}

/**
 * Where a directory sends its SCIM requests: `/scim/v2` on the Management API's host, as Clavia hands it out with
 * every token it issues (`base_url`).
 */
export function scimBaseUrl(managementApi: URL): string {
  return new URL("/scim/v2", managementApi.origin).href;
}

/** `urn:oasis:names:tc:SAML:2.0:nameid-format:persistent` as "persistent". */
export function nameIdFormat(format: string): string {
  return format.split(":").at(-1) ?? format;
}
