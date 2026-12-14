import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { RolesApi } from "@/core/management/management-api";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0 }));
const context = vi.hoisted(() => ({ roles: {} as Partial<RolesApi> }));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    navigation.redirected.push(path);
  },
  unstable_rethrow: () => {},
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
      scopes: ["read:roles", "create:roles", "update:roles", "delete:roles"],
      data: null,
    } satisfies CurrentSession),
    api: { roles: context.roles },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createRole, deleteRole, giveRole, saveRolePermissions, takeRole } =
  await import("@/app/(console)/roles/actions");

const IDLE = { status: "idle" } as const;
const ROLE_ID = "6c1d0e2f-3a4b-4c5d-8e9f-0a1b2c3d4e5f";
const ADA = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";
const GRACE = "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
  context.roles = {};
});

describe("giving a role", () => {
  it("gives it to every person chosen in one call, and says how many", async () => {
    const give = vi.fn<RolesApi["give"]>(async () => {});
    context.roles = { give };

    const state = await giveRole(ROLE_ID, [ADA, GRACE]);

    expect(give).toHaveBeenCalledWith(ROLE_ID, [ADA, GRACE]);
    expect(state).toMatchObject({ status: "success", message: "Role given to 2 users." });
    expect(navigation.refreshed).toBe(1);
  });

  it("asks nothing of Clavia when nobody is chosen", async () => {
    const give = vi.fn<RolesApi["give"]>(async () => {});
    context.roles = { give };

    const state = await giveRole(ROLE_ID, []);

    expect(give).not.toHaveBeenCalled();
    expect(state.status).toBe("error");
  });

  it("names the scope Clavia says is missing", async () => {
    context.roles = {
      give: async () => {
        throw new ManagementError("forbidden", "Forbidden.", [], "update:roles");
      },
    };

    expect(await giveRole(ROLE_ID, [ADA])).toMatchObject({
      status: "error",
      message: "Your roles do not grant update:roles, which this needs.",
    });
    expect(navigation.refreshed).toBe(0);
  });
});

describe("taking a role away", () => {
  it("takes it from that one person", async () => {
    const take = vi.fn<RolesApi["take"]>(async () => {});
    context.roles = { take };

    const state = await takeRole(ROLE_ID, ADA);

    expect(take).toHaveBeenCalledWith(ROLE_ID, ADA);
    expect(state).toMatchObject({ status: "success", message: "Role taken away." });
    expect(navigation.refreshed).toBe(1);
  });
});

describe("saving a role's permissions", () => {
  it("sends the whole set, API by API, as the change bar saves it", async () => {
    const update = vi.fn<RolesApi["update"]>(async () => ({}) as Awaited<ReturnType<RolesApi["update"]>>);
    context.roles = { update };
    const permissions = [
      { resource_server_id: "rs_reports", value: "read:reports" },
      { resource_server_id: "rs_billing", value: "read:reports" },
    ];

    const state = await saveRolePermissions(ROLE_ID, permissions);

    expect(update).toHaveBeenCalledWith(ROLE_ID, { permissions });
    expect(state).toMatchObject({ status: "success", message: "Permissions saved." });
  });

  it("passes on Clavia's refusal of a directory's role holding a Management API permission", async () => {
    context.roles = {
      update: async () => {
        throw new ManagementError("invalid", "A provisionable role cannot hold a system API's permission.", [
          { pointer: "/permissions", parameter: null, detail: "Not on a system API." },
        ]);
      },
    };

    expect(await saveRolePermissions(ROLE_ID, [{ resource_server_id: "rs_mgmt", value: "read:users" }])).toMatchObject({
      status: "error",
      fields: { permissions: "Not on a system API." },
    });
  });
});

describe("creating and deleting a role", () => {
  it("creates it granting nothing, then opens its permissions", async () => {
    const create = vi.fn<RolesApi["create"]>(async () => ({ id: ROLE_ID }) as Awaited<ReturnType<RolesApi["create"]>>);
    context.roles = { create };

    await createRole(IDLE, form({ name: "  Support agent ", description: "" }));

    expect(create).toHaveBeenCalledWith({ name: "Support agent", description: "", provisionable: false });
    expect(navigation.redirected).toEqual([`/roles/${ROLE_ID}/permissions`]);
  });

  it("refuses a role with no name before asking Clavia", async () => {
    const create = vi.fn<RolesApi["create"]>();
    context.roles = { create };

    const state = await createRole(IDLE, form({ name: "   ", description: "" }));

    expect(create).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { name: "Give it a name." } });
  });

  it("goes back to the list once the role is deleted, and stays when Clavia refuses", async () => {
    const remove = vi.fn<RolesApi["delete"]>(async () => {});
    context.roles = { delete: remove };
    await deleteRole(ROLE_ID);
    expect(remove).toHaveBeenCalledWith(ROLE_ID);
    expect(navigation.redirected).toEqual(["/roles"]);

    navigation.redirected = [];
    context.roles = {
      delete: async () => {
        throw new ManagementError("not_found", "No such role.");
      },
    };
    expect((await deleteRole(ROLE_ID)).status).toBe("error");
    expect(navigation.redirected).toEqual([]);
  });
});
