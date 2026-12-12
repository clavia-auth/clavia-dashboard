import { describe, expect, it } from "vitest";

import {
  apiGrantRows,
  applicationGrantRows,
  grantCommand,
  lapsedScopes,
  narrows,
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
      'clavia clients:grant job --audience https://management.clavia.test/api/v1/ --scope "read:users read:clients"',
    );
    expect(grantCommand("job", "https://a.test/", [])).toBe(
      'clavia clients:grant job --audience https://a.test/ --scope ""',
    );
  });
});
