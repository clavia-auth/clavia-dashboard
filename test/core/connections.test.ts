import { describe, expect, it } from "vitest";

import {
  applicationCount,
  applicationsOffering,
  certificateExpiry,
  daysUntil,
  expiringToken,
  inDays,
  isBuiltIn,
  isEnterprise,
  isKind,
  isProvisionable,
  methodState,
  nameIdFormat,
  scimBaseUrl,
  switchedOffStops,
  tokenState,
} from "@/core/connections";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const DAY = 24 * 3600 * 1000;
const at = (days: number) => new Date(NOW + days * DAY).toISOString();

describe("a sign-in method's state", () => {
  it("is On when switched on and able to work", () => {
    expect(methodState({ is_enabled: true, usable: true })).toBe("on");
  });

  it("Needs setup when switched on but unable to work", () => {
    expect(methodState({ is_enabled: true, usable: false })).toBe("needs-setup");
  });

  it("is Off when switched off, whatever else is true", () => {
    expect(methodState({ is_enabled: false, usable: false })).toBe("off");
  });
});

describe("the kinds of sign-in method", () => {
  it("knows the five kinds and nothing else", () => {
    for (const kind of ["database", "social", "passwordless", "oidc", "saml"]) expect(isKind(kind)).toBe(true);
    expect(isKind("ldap")).toBe(false);
    expect(isKind("toString")).toBe(false);
  });

  it("keeps the default pool, the social providers and email codes built in", () => {
    expect(isBuiltIn({ name: "password", strategy: "database" })).toBe(true);
    expect(isBuiltIn({ name: "google", strategy: "social" })).toBe(true);
    expect(isBuiltIn({ name: "email", strategy: "passwordless" })).toBe(true);
    expect(isBuiltIn({ name: "staff", strategy: "database" })).toBe(false);
    expect(isBuiltIn({ name: "okta", strategy: "saml" })).toBe(false);
  });

  it("provisions a pool or an enterprise method, never a social or email one", () => {
    expect(isProvisionable("database")).toBe(true);
    expect(isProvisionable("oidc")).toBe(true);
    expect(isProvisionable("saml")).toBe(true);
    expect(isProvisionable("social")).toBe(false);
    expect(isProvisionable("passwordless")).toBe(false);
    expect(isEnterprise("database")).toBe(false);
    expect(isEnterprise("saml")).toBe(true);
  });
});

describe("the applications that offer a sign-in method", () => {
  const clients = [
    { client_id: "b", name: "Acme Reports", connections: ["password", "okta"] },
    { client_id: "a", name: "Acme Intranet", connections: ["okta"] },
    { client_id: "c", name: "Billing", connections: ["password"] },
  ];

  it("are those whose own list names it, by name", () => {
    expect(applicationsOffering(clients, "okta")).toEqual([
      { id: "a", name: "Acme Intranet" },
      { id: "b", name: "Acme Reports" },
    ]);
    expect(applicationsOffering(clients, "github")).toEqual([]);
  });

  it("are counted in words", () => {
    expect(applicationCount(0)).toBe("No application");
    expect(applicationCount(1)).toBe("1 application");
    expect(applicationCount(1200)).toBe("1,200 applications");
  });

  it("are named in what switching it off stops", () => {
    expect(switchedOffStops("Okta", ["Acme Intranet", "Acme Reports"], false)).toBe(
      "Sign-in through Okta, in Acme Intranet, Acme Reports.",
    );
    expect(switchedOffStops("Okta", ["Acme Intranet"], true)).toBe(
      "Sign-in through Okta, in Acme Intranet, and in every third-party application.",
    );
    expect(switchedOffStops("Okta", [], false)).toBe("Nothing yet: no application offers Okta.");
    expect(switchedOffStops("Okta", [], true)).toContain("every third-party application");
  });

  it("are not guessed when the operator may not read them", () => {
    expect(switchedOffStops("Okta", null, false)).toBe("Sign-in through Okta, in every application that offers it.");
  });
});

describe("a provisioning token's state", () => {
  it("is Clavia's, Expires soon for an active one it flags", () => {
    expect(tokenState({ state: "active", expiring_soon: false })).toBe("active");
    expect(tokenState({ state: "active", expiring_soon: true })).toBe("expires-soon");
    expect(tokenState({ state: "expired", expiring_soon: false })).toBe("expired");
    expect(tokenState({ state: "revoked", expiring_soon: false })).toBe("revoked");
  });

  it("warns of the active token that runs out first, with the days it has left", () => {
    const tokens = [
      { description: "later", state: "active", expiring_soon: true, expires_at: at(20) },
      { description: "first", state: "active", expiring_soon: true, expires_at: at(8.5) },
      { description: "fine", state: "active", expiring_soon: false, expires_at: at(200) },
      { description: "gone", state: "revoked", expiring_soon: false, expires_at: at(2) },
    ] as const;

    expect(expiringToken(tokens, NOW)).toEqual({ token: tokens[1], days: 9 });
  });

  it("warns of nothing when no active token expires within thirty days", () => {
    expect(expiringToken([{ state: "active", expiring_soon: false, expires_at: at(200) }], NOW)).toBeNull();
    expect(expiringToken([], NOW)).toBeNull();
  });
});

describe("days until an instant", () => {
  it("rounds up, and stops at zero once it is past", () => {
    expect(daysUntil(at(0.2), NOW)).toBe(1);
    expect(daysUntil(at(9), NOW)).toBe(9);
    expect(daysUntil(at(-3), NOW)).toBe(0);
  });

  it("reads as words", () => {
    expect(inDays(0)).toBe("today");
    expect(inDays(1)).toBe("tomorrow");
    expect(inDays(9)).toBe("in 9 days");
  });
});

describe("an identity provider's certificate", () => {
  it("shows its date when it is far off", () => {
    expect(certificateExpiry("2028-03-14T00:00:00Z", NOW)).toEqual({ kind: "later", label: "14 March 2028" });
  });

  it("is flagged within thirty days", () => {
    expect(certificateExpiry(at(24), NOW)).toEqual({ kind: "soon", label: "In 24 days" });
    expect(certificateExpiry(at(30), NOW).kind).toBe("soon");
    expect(certificateExpiry(at(31), NOW).kind).toBe("later");
  });

  it("is flagged once past, though Clavia does not enforce the date", () => {
    expect(certificateExpiry("2026-12-01T00:00:00Z", NOW)).toEqual({
      kind: "expired",
      label: "Expired 1 December 2026",
    });
  });

  it("says nothing it was not told", () => {
    expect(certificateExpiry(null, NOW)).toEqual({ kind: "unstated" });
  });
});

describe("what goes to the identity provider and the directory", () => {
  it("sends SCIM to /scim/v2 on the Management API's host", () => {
    expect(scimBaseUrl(new URL("https://management.clavia.test/api/v1"))).toBe(
      "https://management.clavia.test/scim/v2",
    );
  });

  it("names a NameID format by its last word", () => {
    expect(nameIdFormat("urn:oasis:names:tc:SAML:2.0:nameid-format:persistent")).toBe("persistent");
  });
});
