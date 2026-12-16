import { describe, expect, it } from "vitest";

import { tenantAccess } from "@/core/tenants";

const ACME = {
  name: "Acme Reports",
  slug: "acme-reports",
  issuer: "https://auth.acme-reports.example.com",
  hosts: { auth: "auth.acme-reports.example.com", management: "management.acme-reports.example.com" },
};

describe("a tenant's access", () => {
  it("is its own token endpoint, for its own Management API", () => {
    expect(tenantAccess(ACME)).toEqual({
      tokenEndpoint: "https://auth.acme-reports.example.com/oauth2/token",
      audience: "https://management.acme-reports.example.com/api/v1/",
      managementUrl: "https://management.acme-reports.example.com",
    });
  });

  it("does not double a slash an issuer ends with", () => {
    expect(tenantAccess({ ...ACME, issuer: `${ACME.issuer}/` }).tokenEndpoint).toBe(
      "https://auth.acme-reports.example.com/oauth2/token",
    );
  });
});
