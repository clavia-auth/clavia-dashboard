import type { Tenant } from "./management/schemas";

/**
 * How a tenant is administered: its own Management API, at its own management host, with a token from its own token
 * endpoint (the client credentials grant, its audience that API). A system tenant's token reaches nothing of it
 * (clavia's `docs/design/multi-tenancy.md` §6.1), which is why a new tenant comes with a bootstrap client.
 */
export function tenantAccess(tenant: Pick<Tenant, "issuer" | "hosts">): {
  tokenEndpoint: string;
  audience: string;
  managementUrl: string;
} {
  const managementUrl = `https://${tenant.hosts.management}`;

  return {
    tokenEndpoint: `${tenant.issuer.replace(/\/+$/, "")}/oauth2/token`,
    audience: `${managementUrl}/api/v1/`,
    managementUrl,
  };
}
