import { describe, expect, it } from "vitest";

import {
  actsForPeople,
  apiGrantRows,
  applicationGrantRows,
  grantCommand,
  lapsedScopes,
  losingAccess,
  mayReach,
  narrows,
  userAccessCommand,
  usesClientCredentials,
} from "@/core/client-grants";
import type { Client, ClientGrant, ResourceServer } from "@/core/management/schemas";

const api = (id: string, name: string, isSystem = false) =>
  ({ id, name, identifier: `https://${id}.test/`, is_system: isSystem, permissions: [] }) as unknown as ResourceServer;

const client = (clientId: string, name: string, grantTypes: Client["grant_types"]) =>
  ({ client_id: clientId, name, grant_types: grantTypes }) as Client;

const grant = (clientId: string, resourceServerId: string, scopes: string[] = []) =>
  ({
    client_id: clientId,
    resource_server_id: resourceServerId,
    audience: `https://${resourceServerId}.test/`,
    subject_type: "client",
    is_system: false,
    scopes,
    grantable: scopes,
    created_at: "2026-12-12T10:00:00Z",
    updated_at: "2026-12-12T10:00:00Z",
  }) satisfies ClientGrant;

describe("client grants", () => {
  it("knows an application can only redeem a grant with the client credentials grant", () => {
    expect(usesClientCredentials(client("job", "Job", ["client_credentials"]))).toBe(true);
    expect(usesClientCredentials(client("web", "Web", ["authorization_code", "refresh_token"]))).toBe(false);
  });

  it("puts every API beside the application's grant, the server's own last", () => {
    const rows = apiGrantRows(
      [api("rs_mgmt", "Management", true), api("rs_reports", "Reports"), api("rs_billing", "Billing")],
      [grant("job", "rs_reports", ["reports:read"]), grant("job", "rs_elsewhere")],
    );

    expect(rows.map((row) => [row.api.name, row.grant?.scopes ?? null])).toEqual([
      ["Billing", null],
      ["Reports", ["reports:read"]],
      ["Management", null],
    ]);
  });

  it("offers an API to every machine application, and keeps one that holds a grant whatever it uses now", () => {
    const rows = applicationGrantRows(
      [
        client("web", "Web", ["authorization_code"]),
        client("zeta", "Zeta job", ["client_credentials"]),
        client("alpha", "Alpha job", ["client_credentials"]),
        client("former", "Former job", ["authorization_code"]),
      ],
      [grant("zeta", "rs_reports"), grant("former", "rs_reports")],
    );

    expect(rows.map((row) => [row.client.client_id, row.grant !== null])).toEqual([
      ["former", true],
      ["zeta", true],
      ["alpha", false],
    ]);
  });

  it("says a change narrows a grant when it takes a scope away, whatever it adds", () => {
    expect(narrows(["a", "b"], ["a"])).toBe(true);
    expect(narrows(["a"], ["b"])).toBe(true);
    expect(narrows(["a"], ["a", "b"])).toBe(false);
    expect(narrows([], [])).toBe(false);
  });

  it("names the scopes a grant records that its API no longer defines", () => {
    expect(lapsedScopes({ scopes: ["a", "b", "c"], grantable: ["b"] })).toEqual(["a", "c"]);
  });

  it("writes the shell command with the audience as an option", () => {
    expect(grantCommand("job", "https://management.clavia.test/api/v1/", ["read:users", "read:clients"])).toBe(
      'bin/clavia clients:grant job --audience https://management.clavia.test/api/v1/ --scope "read:users read:clients"',
    );
    expect(grantCommand("job", "https://a.test/", [])).toBe(
      'bin/clavia clients:grant job --audience https://a.test/ --scope ""',
    );
  });
});

describe("user grants", () => {
  it("knows an application acts for people through the code or the device grant", () => {
    expect(actsForPeople(client("web", "Web", ["authorization_code", "refresh_token"]))).toBe(true);
    expect(actsForPeople(client("tv", "TV", ["urn:ietf:params:oauth:grant-type:device_code"]))).toBe(true);
    expect(actsForPeople(client("job", "Job", ["client_credentials"]))).toBe(false);
  });

  it("offers an API to every application acting for people, and keeps one that holds a user grant", () => {
    const rows = applicationGrantRows(
      [
        client("web", "Web", ["authorization_code"]),
        client("job", "Job", ["client_credentials"]),
        client("former", "Former web", ["client_credentials"]),
        client("tv", "TV", ["urn:ietf:params:oauth:grant-type:device_code"]),
      ],
      [grant("former", "rs_reports"), grant("tv", "rs_reports")],
      "user",
    );

    expect(rows.map((row) => [row.client.client_id, row.grant !== null])).toEqual([
      ["former", true],
      ["tv", true],
      ["web", false],
    ]);
  });

  it("names the applications acting for people with no user grant, who lose access at the switch", () => {
    const rows = applicationGrantRows(
      [
        client("web", "Web", ["authorization_code"]),
        client("tv", "TV", ["urn:ietf:params:oauth:grant-type:device_code"]),
        client("former", "Former web", ["client_credentials"]),
      ],
      [grant("tv", "rs_reports"), grant("former", "rs_reports")],
      "user",
    );

    expect(losingAccess(rows).map((row) => row.client_id)).toEqual(["web"]);
  });

  it("knows an application that registered itself reaches only an API that accepts such applications", () => {
    const open = { registration: { access: "open" } } as Client;
    const vetted = { registration: { access: "protected" } } as Client;
    const operators = { registration: null } as Client;

    expect(mayReach(open, { allow_openly_registered_clients: false })).toBe(false);
    expect(mayReach(open, { allow_openly_registered_clients: true })).toBe(true);
    expect(mayReach(vetted, { allow_openly_registered_clients: false })).toBe(true);
    expect(mayReach(operators, { allow_openly_registered_clients: false })).toBe(true);
  });

  it("writes the shell commands for a system API's user grant and its policy", () => {
    expect(grantCommand("web", "https://a.test/", ["read:users"], "user")).toBe(
      'bin/clavia clients:grant web --audience https://a.test/ --for-people --scope "read:users"',
    );
    expect(userAccessCommand("https://a.test/", "granted")).toBe("bin/clavia apis:user-access https://a.test/ granted");
  });
});
