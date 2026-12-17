import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { BrandingApi, OrganizationsApi } from "@/core/management/management-api";
import type { Organization, Role } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0, redirected: [] as string[] }));
const context = vi.hoisted(() => ({
  organizations: {} as Partial<OrganizationsApi>,
  branding: {} as Partial<BrandingApi>,
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    navigation.redirected.push(to);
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
      scopes: ["read:organizations", "create:organizations", "update:organizations", "delete:organizations"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const {
  addMembers,
  createOrganization,
  deleteOrganization,
  removeMember,
  removeOrganizationLogo: removeOrganizationLogo_,
  replaceMemberRoles,
  saveOrganizationLook,
  updateOrganization,
  updateOrganizationMetadata,
} = await import("@/app/(console)/organizations/actions");

const IDLE = { status: "idle" } as const;
const ID = "org_K4q8Zt2Lm6Xp9Wd3";
const ADA = "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f";
const INITECH: Organization = {
  id: ID,
  name: "initech",
  display_name: "Initech",
  metadata: {},
  created_at: "2026-12-17T10:00:00Z",
};
const role = (id: string) => ({ id, name: id, description: "" }) as Role;

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

beforeEach(() => {
  navigation.refreshed = 0;
  navigation.redirected = [];
  context.organizations = {};
  context.branding = {};
});

describe("creating an organization", () => {
  it("sends its name in lower case, leaves the display name to Clavia when none is given, and opens its page", async () => {
    const create = vi.fn(async () => INITECH);
    context.organizations = { create };

    await createOrganization(IDLE, form({ name: " Initech ", display_name: "" }));

    expect(create).toHaveBeenCalledWith({ name: "initech" });
    expect(navigation.redirected).toEqual([`/organizations/${ID}`]);
  });

  it("refuses a name Clavia would, before it sees it", async () => {
    const create = vi.fn(async () => INITECH);
    context.organizations = { create };

    const state = await createOrganization(IDLE, form({ name: "Init tech!", display_name: "" }));

    expect(state).toMatchObject({ status: "error", fields: { name: expect.stringContaining("Only a to z") } });
    expect(create).not.toHaveBeenCalled();
  });

  it("says a taken name at its field", async () => {
    context.organizations = {
      create: async () => {
        throw new ManagementError("conflict", "An organization of that name exists.");
      },
    };

    const state = await createOrganization(IDLE, form({ name: "initech", display_name: "Initech" }));

    expect(state).toMatchObject({
      status: "error",
      fields: { name: "Another organization is named “initech”. Choose another." },
    });
    expect(navigation.redirected).toEqual([]);
  });
});

describe("changing an organization", () => {
  it("saves its name and display name", async () => {
    const update = vi.fn(async () => INITECH);
    context.organizations = { update };

    const state = await updateOrganization(ID, IDLE, form({ name: "initech", display_name: "Initech Inc." }));

    expect(update).toHaveBeenCalledWith(ID, { name: "initech", display_name: "Initech Inc." });
    expect(state).toMatchObject({ status: "success" });
    expect(navigation.refreshed).toBe(1);
  });

  it("replaces its metadata whole, and refuses what is no JSON object", async () => {
    const update = vi.fn(async () => INITECH);
    context.organizations = { update };

    await updateOrganizationMetadata(ID, IDLE, form({ metadata: '{"plan": "gold"}' }));
    const refused = await updateOrganizationMetadata(ID, IDLE, form({ metadata: "[1]" }));

    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith(ID, { metadata: { plan: "gold" } });
    expect(refused).toMatchObject({ status: "error", fields: { metadata: expect.stringContaining("JSON object") } });
  });

  it("deletes it, then goes back to the list", async () => {
    const remove = vi.fn(async () => {});
    context.organizations = { delete: remove };

    await deleteOrganization(ID);

    expect(remove).toHaveBeenCalledWith(ID);
    expect(navigation.redirected).toEqual(["/organizations"]);
  });
});

describe("its members", () => {
  it("adds several at once, and removes one", async () => {
    const add = vi.fn(async () => {});
    const remove = vi.fn(async () => {});
    context.organizations = { addMembers: add, removeMember: remove };

    expect(await addMembers(ID, [ADA, "9b2c7e4a-1d3f-4a6b-9c8e-2f1a0b3c4d5e"])).toMatchObject({
      message: "2 members added.",
    });
    expect(await removeMember(ID, ADA)).toMatchObject({ message: "Member removed." });
    expect(add).toHaveBeenCalledWith(ID, [ADA, "9b2c7e4a-1d3f-4a6b-9c8e-2f1a0b3c4d5e"]);
    expect(remove).toHaveBeenCalledWith(ID, ADA);
  });

  it("sends only the difference when a member's roles change: the new ones in one call, then each taken", async () => {
    const giveRoles = vi.fn(async () => {});
    const takeRole = vi.fn(async () => {});
    context.organizations = {
      memberRoles: async () => [role("rol_A"), role("rol_B")],
      giveRoles,
      takeRole,
    };

    const state = await replaceMemberRoles(ID, ADA, ["rol_B", "rol_C", "rol_D"]);

    expect(giveRoles).toHaveBeenCalledWith(ID, ADA, ["rol_C", "rol_D"]);
    expect(takeRole).toHaveBeenCalledTimes(1);
    expect(takeRole).toHaveBeenCalledWith(ID, ADA, "rol_A");
    expect(state).toMatchObject({ status: "success", message: "Roles saved." });
  });

  it("changes nothing when the roles chosen are those held", async () => {
    const giveRoles = vi.fn(async () => {});
    const takeRole = vi.fn(async () => {});
    context.organizations = { memberRoles: async () => [role("rol_A")], giveRoles, takeRole };

    expect(await replaceMemberRoles(ID, ADA, ["rol_A"])).toMatchObject({ message: "Nothing to change." });
    expect(giveRoles).not.toHaveBeenCalled();
    expect(takeRole).not.toHaveBeenCalled();
  });
});

describe("its look", () => {
  const before = (values: Record<string, string>) => {
    const data = new FormData();
    for (const field of ["accent_color", "page_background.light", "page_background.dark"]) {
      data.set(field, values[field] ?? "");
      data.set(`before_${field}`, "");
    }

    return data;
  };

  it("sends its colour and backgrounds that changed, never a name, and its logo", async () => {
    const updateOrganization = vi.fn(async () => ({
      display_name: "Initech",
      accent_color: "#1f2a44",
      page_background: { light: null, dark: null },
      logo_version: null,
    }));
    const setOrganizationLogo = vi.fn(async () => {});
    context.branding = { updateOrganization, setOrganizationLogo };
    const form = before({ accent_color: "#1F2A44" });
    form.set("display_name", "Not a field here");
    form.set("logo", new File([new Uint8Array([137, 80])], "logo.png", { type: "image/png" }));

    const state = await saveOrganizationLook(ID, IDLE, form);

    expect(updateOrganization).toHaveBeenCalledWith(ID, { accent_color: "#1f2a44" });
    expect(setOrganizationLogo).toHaveBeenCalledWith(ID, { type: "image/png", bytes: expect.any(ArrayBuffer) });
    expect(state).toMatchObject({ status: "success", message: "Look saved." });
  });

  it("removes its logo, the tenant's showing again", async () => {
    const removeOrganizationLogo = vi.fn(async () => {});
    context.branding = { removeOrganizationLogo };

    expect(await removeOrganizationLogo_(ID)).toMatchObject({ message: "Its pages show the tenant's logo again." });
    expect(removeOrganizationLogo).toHaveBeenCalledWith(ID);
  });
});
