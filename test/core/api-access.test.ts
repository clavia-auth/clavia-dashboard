import { describe, expect, it } from "vitest";

import {
  applicationsWithAccess,
  counted,
  deletionStops,
  grantsOnApi,
  holdersOf,
  peopleThroughRoles,
  rolesOnApi,
} from "@/core/api-access";
import type { Client, ClientGrant, ResourceServer, RoleWithPermissions } from "@/core/management/schemas";

import { client } from "../support/clients";

const role = (id: string, name: string, permissions: [string, string][], holders = 0): RoleWithPermissions => ({
  id,
  name,
  description: "",
  provisionable: false,
  created_at: "2026-03-14T09:00:00Z",
  user_count: holders,
  permissions: permissions.map(([resource_server_id, value]) => ({
    resource_server_id,
    resource_server_identifier: `https://${resource_server_id}.test/`,
    value,
    description: "",
  })),
});

const grant = (clientId: string, subject: "client" | "user", scopes: string[]): ClientGrant =>
  ({
    client_id: clientId,
    resource_server_id: "rs_reports",
    audience: "https://api.acme.example/reports",
    subject_type: subject,
    is_system: false,
    scopes,
    grantable: scopes,
    created_at: "2026-03-14T09:00:00Z",
    updated_at: "2026-03-14T09:00:00Z",
  }) as ClientGrant;

const REPORTS = {
  is_system: false,
  user_access: "all",
  allow_openly_registered_clients: false,
} as Pick<ResourceServer, "is_system" | "user_access" | "allow_openly_registered_clients">;

const web = client({ client_id: "acme-reports", name: "Acme Reports" });
const job = client({ client_id: "billing-sync", name: "Billing sync", grant_types: ["client_credentials"] });
const unvetted = client({
  client_id: "tpc_open",
  name: "Expense Scanner",
  is_first_party: false,
  registration: { access: "open", initial_access_token_id: null, registered_at: "2026-03-14T09:00:00Z" },
} as Partial<Client>);
const idle = client({ client_id: "nightly-export", name: "Nightly export", grant_types: ["client_credentials"] });

describe("who holds an API's permissions", () => {
  it("keeps the roles holding one, with what they hold there and how many hold them, by name", () => {
    const roles = rolesOnApi("rs_reports", [
      role("r2", "Support", [["rs_reports", "read:reports"]]),
      role(
        "r1",
        "Analyst",
        [
          ["rs_reports", "read:reports"],
          ["rs_reports", "export:reports"],
          ["rs_billing", "read:invoices"],
        ],
        12,
      ),
      role("r3", "Billing", [["rs_billing", "read:invoices"]], 4),
    ]);

    expect(roles).toEqual([
      { id: "r1", name: "Analyst", values: ["read:reports", "export:reports"], holders: 12 },
      { id: "r2", name: "Support", values: ["read:reports"], holders: 0 },
    ]);
  });

  it("names each grant by its application, or its client ID where the name is not known", () => {
    expect(
      grantsOnApi([grant("billing-sync", "client", ["read:reports"]), grant("x", "user", [])], {
        "billing-sync": "Billing sync",
      }),
    ).toEqual([
      { clientId: "billing-sync", name: "Billing sync", subject: "client", scopes: ["read:reports"] },
      { clientId: "x", name: "x", subject: "user", scopes: [] },
    ]);
  });

  it("finds the roles and grants a removal takes something from, and what", () => {
    const losing = holdersOf(
      ["export:reports"],
      [
        { id: "r1", name: "Analyst", values: ["read:reports", "export:reports"], holders: 12 },
        { id: "r2", name: "Support", values: ["read:reports"], holders: 3 },
      ],
      [
        { clientId: "billing-sync", name: "Billing sync", subject: "client", scopes: ["export:reports"] },
        { clientId: "acme-reports", name: "Acme Reports", subject: "user", scopes: ["read:reports"] },
      ],
    );

    expect(losing.roles.map((each) => [each.name, each.losing])).toEqual([["Analyst", ["export:reports"]]]);
    expect(losing.grants.map((each) => [each.name, each.subject, each.losing])).toEqual([
      ["Billing sync", "client", ["export:reports"]],
    ]);
  });
});

describe("the applications that can get a token for an API", () => {
  const grants = [grant("billing-sync", "client", ["read:reports"])];

  it("counts machine applications with a grant, and every application acting for people it admits", () => {
    expect(applicationsWithAccess(REPORTS, [web, job, unvetted, idle], grants, []).map((each) => each.name)).toEqual([
      "Acme Reports",
      "Billing sync",
    ]);
  });

  it("counts an unvetted application where the API accepts it", () => {
    expect(
      applicationsWithAccess({ ...REPORTS, allow_openly_registered_clients: true }, [unvetted], [], []),
    ).toHaveLength(1);
  });

  it("counts only the applications granted for people when it admits only granted ones", () => {
    const granted = { ...REPORTS, user_access: "granted" as const };

    expect(applicationsWithAccess(granted, [web, job], grants, [])).toEqual([job]);
    expect(applicationsWithAccess(granted, [web, job], grants, [grant("acme-reports", "user", [])])).toEqual([
      web,
      job,
    ]);
  });

  it("counts people between the most any role has and every role's holders added up, Clavia counting per role", () => {
    expect(peopleThroughRoles([{ user_count: 120 }, { user_count: 28 }, { user_count: 0 }])).toEqual({
      kind: "counted",
      roles: 3,
      least: 120,
      most: 148,
    });
  });

  it("counts people exactly when at most one role has holders, and nobody without a role", () => {
    expect(peopleThroughRoles([{ user_count: 12 }, { user_count: 0 }])).toMatchObject({ least: 12, most: 12 });
    expect(peopleThroughRoles([])).toEqual({ kind: "counted", roles: 0, least: 0, most: 0 });
  });
});

describe("what deleting an API says it stops", () => {
  it("counts the applications and the people who lose access", () => {
    expect(
      deletionStops("Reports API", {
        applications: { count: 2, complete: true },
        people: { kind: "counted", roles: 1, least: 148, most: 148 },
      }),
    ).toBe("Tokens for Reports API: 2 applications and 148 people lose access.");
    expect(
      deletionStops("Reports API", {
        applications: { count: 500, complete: false },
        people: { kind: "counted", roles: 2, least: 1, most: 1 },
      }),
    ).toBe("Tokens for Reports API: at least 500 applications and 1 person lose access.");
  });

  it("gives the people as a range when someone may hold two of the roles, and says why", () => {
    expect(
      deletionStops("Reports API", {
        applications: { count: 2, complete: true },
        people: { kind: "counted", roles: 3, least: 1204, most: 1480 },
      }),
    ).toBe(
      "Tokens for Reports API: 2 applications and between 1,204 and 1,480 people lose access. Its 3 roles have 1,480 holders between them, and someone holding two counts in both.",
    );
  });

  it("says nothing live stops when nothing reaches it", () => {
    expect(
      deletionStops("Reports API", {
        applications: { count: 0, complete: true },
        people: { kind: "counted", roles: 1, least: 0, most: 0 },
      }),
    ).toBe(
      "Nothing live: no application can get a token for Reports API, and nobody holds a role granting anything on it.",
    );
  });

  it("says anyone signing in loses it where the API does not enforce roles", () => {
    expect(
      deletionStops("Reports API", { applications: { count: 1, complete: true }, people: { kind: "anyone" } }),
    ).toBe(
      "Tokens for Reports API: 1 application loses access, and with it everyone who signs in through it, since Reports API does not enforce roles.",
    );
  });

  it("names the scope it lacks to count, and counts the rest", () => {
    expect(
      deletionStops("Reports API", {
        applications: { count: 2, complete: true },
        people: { kind: "unknown", scope: "read:roles" },
      }),
    ).toBe(
      "Tokens for Reports API: 2 applications lose access. Your roles do not grant read:roles, so the people are not counted.",
    );
    expect(
      deletionStops("Reports API", {
        applications: { unknown: "read:clients" },
        people: { kind: "unknown", scope: "read:roles" },
      }),
    ).toBe(
      "Tokens for Reports API, whoever holds them. Your roles do not grant read:clients or read:roles, so who loses access is not counted.",
    );
  });

  it("words a count", () => {
    expect(counted(1, "person", "people")).toBe("1 person");
    expect(counted(500, "application", "applications", false)).toBe("at least 500 applications");
    expect(counted(1204, "person", "people")).toBe("1,204 people");
  });
});
