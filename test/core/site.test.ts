import { describe, expect, it } from "vitest";

import { otherTenantScopes, rootDomain, siteOf, type SiteSettings, TENANT_CLIENT_ID } from "@/core/site";

const SETTINGS: SiteSettings = {
  issuer: new URL("https://auth.example.com"),
  managementApi: new URL("https://management.example.com/api/v1/"),
  dashboardUrl: "https://management.example.com/dashboard",
  clientId: "dashboard-system",
  tenants: true,
};

describe("the tenant a host stands for", () => {
  it("is the system tenant on its own host, with its settings", () => {
    expect(siteOf("management.example.com", SETTINGS)).toEqual({
      tenant: null,
      issuer: SETTINGS.issuer,
      managementApi: SETTINGS.managementApi,
      dashboardUrl: SETTINGS.dashboardUrl,
      clientId: "dashboard-system",
    });
  });

  it("is a tenant on management.{slug}.{root}, with the addresses Clavia derives and the dashboard's client there", () => {
    const site = siteOf("MANAGEMENT.Acme.example.com", SETTINGS);

    expect(site?.tenant).toBe("acme");
    expect(site?.issuer.href).toBe("https://auth.acme.example.com/");
    expect(site?.managementApi.href).toBe("https://management.acme.example.com/api/v1/");
    expect(site?.dashboardUrl).toBe("https://management.acme.example.com/dashboard");
    expect(site?.clientId).toBe(TENANT_CLIENT_ID);
  });

  it("is none for any other host", () => {
    for (const host of [
      null,
      "auth.example.com",
      "management.example.com:8443",
      "management.acme.example.com.",
      "management.a.b.example.com",
      "management.ab.example.com",
      "management.-acme.example.com",
      "management.acme-.example.com",
      "management.xn--acme.example.com",
      "management.acme.example.org",
      "management.acme.evil-example.com",
      "management..example.com",
      "management.acme.example.com:443",
    ]) {
      expect(siteOf(host, SETTINGS), String(host)).toBeNull();
    }
  });

  it("is the system tenant alone without the key tenants' clients authenticate by", () => {
    expect(siteOf("management.acme.example.com", { ...SETTINGS, tenants: false })).toBeNull();
    expect(siteOf("management.example.com", { ...SETTINGS, tenants: false })?.tenant).toBeNull();
  });

  it("is the system tenant alone when its hosts do not follow Clavia's rule", () => {
    const custom = { ...SETTINGS, issuer: new URL("https://login.example.com") };

    expect(rootDomain(custom)).toBeNull();
    expect(siteOf("management.acme.example.com", custom)).toBeNull();
    expect(rootDomain(SETTINGS)).toBe("example.com");
  });

  it("asks another tenant for every scope but the tenants', which its Management API does not define", () => {
    const requested = ["openid", "read:users", "read:tenants", "create:tenants", "update:tenants", "delete:tenants"];

    expect(otherTenantScopes(requested)).toEqual(["openid", "read:users"]);
  });
});
