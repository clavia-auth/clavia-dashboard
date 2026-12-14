import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { ResourceServersApi } from "@/core/management/management-api";
import type { ResourceServer } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0 }));
const context = vi.hoisted(() => ({ resourceServers: {} as Partial<ResourceServersApi>, scopes: [] as string[] }));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    navigation.redirected.push(path);
  },
  unstable_rethrow: () => {},
  notFound: () => {
    throw new Error("not found");
  },
}));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: context.scopes,
      data: null,
    } satisfies CurrentSession),
    api: {
      resourceServers: context.resourceServers,
      clients: { list: async () => ({ items: [], total: 0, page: 1, per_page: 100 }) },
      clientGrants: { onApi: async () => ({ items: [], total: 0, page: 1, per_page: 100 }) },
      userGrants: { onApi: async () => ({ items: [], total: 0, page: 1, per_page: 100 }) },
    },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createApi, saveApiSettings, accessAtStake, deleteApi } = await import("@/app/(console)/apis/actions");
const { savePermissions } = await import("@/app/(console)/apis/[apiId]/permissions/actions");
const { saveApiClaims } = await import("@/app/(console)/apis/[apiId]/claims/actions");
const { setUserAccess } = await import("@/app/(console)/client-grant-actions");

const IDLE = { status: "idle" } as const;
const REPORTS = { id: "rs_reports", name: "Reports API", enforce_policies: false } as ResourceServer;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

function resourceServers(overrides: Partial<ResourceServersApi> = {}) {
  const create = vi.fn<ResourceServersApi["create"]>(async () => REPORTS);
  const update = vi.fn<ResourceServersApi["update"]>(async () => REPORTS);
  const remove = vi.fn<ResourceServersApi["delete"]>(async () => {});
  const get = vi.fn<ResourceServersApi["get"]>(async () => REPORTS);
  context.resourceServers = { create, update, delete: remove, get, ...overrides };

  return { create, update, remove };
}

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
  context.scopes = ["read:resource_servers", "update:resource_servers", "read:clients", "read:client_grants"];
});

describe("creating an API", () => {
  it("registers it with no permission, then leads to its Permissions tab", async () => {
    const { create } = resourceServers();

    await createApi(
      IDLE,
      form({
        name: "Reports API",
        identifier: "https://api.acme.example/reports",
        enforce_policies: "on",
        access_token_format: "opaque",
      }),
    );

    expect(create).toHaveBeenCalledWith({
      name: "Reports API",
      identifier: "https://api.acme.example/reports",
      enforce_policies: true,
      access_token_format: "opaque",
      permissions: [],
    });
    expect(navigation.redirected).toEqual(["/apis/rs_reports/permissions"]);
  });

  it("refuses an audience that is not an absolute URI, before Clavia sees it", async () => {
    const { create } = resourceServers();

    const state = await createApi(
      IDLE,
      form({ name: "Reports API", identifier: "reports", access_token_format: "jwt" }),
    );

    expect(create).not.toHaveBeenCalled();
    expect(state).toMatchObject({
      status: "error",
      fields: { identifier: "An absolute URI, such as https://api.example/." },
    });
  });
});

describe("saving an API's settings", () => {
  it("sends only what changed", async () => {
    const { update } = resourceServers();

    const state = await saveApiSettings("rs_reports", { access_token_format: "opaque" });

    expect(update).toHaveBeenCalledWith("rs_reports", { access_token_format: "opaque" });
    expect(state).toMatchObject({ status: "success", message: "Settings saved." });
    expect(navigation.refreshed).toBe(1);
  });

  it("refuses a field the tab does not edit", async () => {
    const { update } = resourceServers();

    expect(await saveApiSettings("rs_reports", { identifier: "https://elsewhere.example/" })).toMatchObject({
      status: "error",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("shows Clavia's refusal at its field", async () => {
    resourceServers({
      update: async () => {
        throw new ManagementError("invalid", "Passkeys are off.", [
          { pointer: "/mfa_policy", parameter: null, detail: "Passkeys are turned off on this server." },
        ]);
      },
    });

    expect(await saveApiSettings("rs_reports", { mfa_policy: "phishing_resistant" })).toMatchObject({
      status: "error",
      fields: { mfa_policy: "Passkeys are turned off on this server." },
    });
  });
});

describe("deleting an API", () => {
  it("counts who loses access before, with what the operator may read", async () => {
    resourceServers();

    expect(await accessAtStake("rs_reports")).toEqual({
      stake: { applications: { count: 0, complete: true }, people: { kind: "anyone" } },
      message: null,
    });
  });

  it("says why it could not count", async () => {
    resourceServers({
      get: async () => {
        throw new ManagementError("service_unavailable", "Clavia is not answering.", []);
      },
    });

    expect(await accessAtStake("rs_reports")).toEqual({ stake: null, message: "Clavia is not answering." });
  });

  it("deletes it, then goes back to the list", async () => {
    const { remove } = resourceServers();

    await deleteApi("rs_reports");

    expect(remove).toHaveBeenCalledWith("rs_reports");
    expect(navigation.redirected).toEqual(["/apis"]);
  });
});

describe("saving an API's permissions and claims", () => {
  it("replaces the permissions whole, each value once", async () => {
    const { update } = resourceServers();

    const state = await savePermissions("rs_reports", [{ value: " read:reports ", description: "Read reports" }]);
    expect(update).toHaveBeenCalledWith("rs_reports", {
      permissions: [{ value: "read:reports", description: "Read reports" }],
    });
    expect(state).toMatchObject({ status: "success", message: "Permissions saved." });

    expect(
      await savePermissions("rs_reports", [
        { value: "read:reports", description: "" },
        { value: "read:reports", description: "" },
      ]),
    ).toMatchObject({ status: "error", message: "Each value appears once." });
  });

  it("sends the claims as an API's mappings", async () => {
    const { update } = resourceServers();

    await saveApiClaims("rs_reports", [{ name: "team", kind: "app_metadata", detail: "team.id", value: "", in: [] }]);

    expect(update).toHaveBeenCalledWith("rs_reports", { claims: [{ name: "team", source: "app_metadata.team.id" }] });
  });
});

describe("switching whom an API admits to act for people", () => {
  it("admits only granted applications, and says so", async () => {
    const { update } = resourceServers();

    expect(await setUserAccess("rs_reports", "granted")).toMatchObject({
      status: "success",
      message: "Only granted applications may act for people on this API now.",
    });
    expect(update).toHaveBeenCalledWith("rs_reports", { user_access: "granted" });
  });

  it("admits every application again, and says so", async () => {
    const { update } = resourceServers();

    expect(await setUserAccess("rs_reports", "all")).toMatchObject({
      status: "success",
      message: "Every application may act for people on this API now.",
    });
    expect(update).toHaveBeenCalledWith("rs_reports", { user_access: "all" });
  });
});
