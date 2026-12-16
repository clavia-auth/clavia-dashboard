/**
 * Which of Clavia's tenants a host stands for (clavia's `docs/design/multi-tenancy-organisations.md` §2, *The dashboard
 * of every tenant*, §5.7). One deployment serves every tenant on that tenant's own management host, by Clavia's own rule:
 * `management.{root}` is the system tenant, `management.{slug}.{root}` the tenant `slug`, and each signs in with the
 * issuer on the matching `auth.` host. Any other host stands for none.
 */

/** A tenant as this dashboard serves it, on one host. */
export type Site = Readonly<{
  /** The tenant's slug, or null for the system tenant. */
  tenant: string | null;
  /** Its issuer: `https://auth.{slug}.{root}`. */
  issuer: URL;
  /** Its Management API, which is also its identifier: `https://management.{slug}.{root}/api/v1/`. */
  managementApi: URL;
  /** Where the dashboard is reached for it, without a trailing slash: `https://management.{slug}.{root}/dashboard`. */
  dashboardUrl: string;
  /** The dashboard's client at that issuer. */
  clientId: string;
}>;

/** What the rule is worked out from: the system tenant's settings, and whether other tenants are served. */
export type SiteSettings = Readonly<{
  /** The system tenant's issuer (`CLAVIA_ISSUER`). */
  issuer: URL;
  /** The system tenant's Management API (`CLAVIA_MANAGEMENT_API`). */
  managementApi: URL;
  /** Where the dashboard is reached for the system tenant (`DASHBOARD_URL`), without a trailing slash. */
  dashboardUrl: string;
  /** The dashboard's client at the system tenant (`CLAVIA_CLIENT_ID`). */
  clientId: string;
  /** Whether the dashboard serves the other tenants: it holds the key their clients authenticate by. */
  tenants: boolean;
}>;

/**
 * The Management API's scopes only the system tenant's defines (Clavia's `ManagementPermission::isTheSystemTenants()`):
 * the tenants themselves. Another tenant's Management API defines none of them, and Clavia refuses a request for a scope
 * nothing defines (`invalid_scope`), so the dashboard asks another tenant for the rest alone.
 */
export const SYSTEM_TENANT_SCOPES: readonly string[] = [
  "create:tenants",
  "read:tenants",
  "update:tenants",
  "delete:tenants",
];

/** What the dashboard asks a tenant other than the system one for, of `requested`: all but the system tenant's own. */
export function otherTenantScopes(requested: readonly string[]): readonly string[] {
  return requested.filter((scope) => !SYSTEM_TENANT_SCOPES.includes(scope));
}

/** The dashboard's client in every tenant but the system one, as Clavia registers it (`dashboard:register`). */
export const TENANT_CLIENT_ID = "clavia-dashboard";

/**
 * A tenant's slug, as Clavia holds it (`TenantSlug`): one DNS label of 3 to 40 lower-case letters, digits and hyphens,
 * neither starting nor ending with a hyphen, never an internationalised name's `xn--`.
 */
const SLUG = /^(?!xn--)[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/**
 * The root domain the system tenant's hosts are under, when they follow Clavia's rule (`auth.{root}` and
 * `management.{root}`); null otherwise, and then the dashboard serves the system tenant alone.
 */
export function rootDomain(settings: Pick<SiteSettings, "issuer" | "dashboardUrl">): string | null {
  const auth = settings.issuer.hostname;
  const management = new URL(settings.dashboardUrl).hostname;
  if (!auth.startsWith("auth.") || !management.startsWith("management.")) {
    return null;
  }
  const root = auth.slice("auth.".length);

  return management === `management.${root}` && settings.issuer.port === "" ? root : null;
}

/**
 * The tenant `host` (a request's `Host`, compared lower-cased, never trusted further) stands for, or null. The system
 * tenant's host is its settings' own; a tenant's is `management.{slug}.{root}` exactly, on the default port, when
 * the dashboard serves tenants. Whether the tenant exists is Clavia's to say: its issuer's discovery must name it.
 */
export function siteOf(host: string | null, settings: SiteSettings): Site | null {
  if (host === null) {
    return null;
  }
  const name = host.toLowerCase();
  const system = new URL(settings.dashboardUrl);
  if (name === system.host) {
    return {
      tenant: null,
      issuer: settings.issuer,
      managementApi: settings.managementApi,
      dashboardUrl: settings.dashboardUrl,
      clientId: settings.clientId,
    };
  }
  const root = rootDomain(settings);
  if (!settings.tenants || root === null || !name.startsWith("management.") || !name.endsWith(`.${root}`)) {
    return null;
  }
  const slug = name.slice("management.".length, name.length - root.length - 1);
  if (!SLUG.test(slug)) {
    return null;
  }
  const managementHost = `management.${slug}.${root}`;

  return {
    tenant: slug,
    issuer: new URL(`https://auth.${slug}.${root}`),
    managementApi: new URL(`https://${managementHost}${settings.managementApi.pathname}`),
    dashboardUrl: `https://${managementHost}${system.pathname.replace(/\/+$/, "")}`,
    clientId: TENANT_CLIENT_ID,
  };
}
