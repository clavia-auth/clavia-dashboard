import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { TenantsApi } from "@/core/management/management-api";
import type { CreatedTenant, Tenant } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0, redirected: [] as string[] }));
const context = vi.hoisted(() => ({ tenants: {} as Partial<TenantsApi> }));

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
      scopes: ["read:tenants", "create:tenants", "update:tenants", "delete:tenants"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createTenant, deleteTenant, renameTenant, setTenantKeys } = await import("@/app/(console)/tenants/actions");

const IDLE = { status: "idle" } as const;
const ID = "8d1f4b6e-2a7c-4e93-b5d0-6c3a9f1e7b24";

const TENANT: Tenant = {
  id: ID,
  slug: "acme-reports",
  name: "Acme Reports",
  system: false,
  issuer: "https://auth.acme-reports.clavia.test",
  hosts: { auth: "auth.acme-reports.clavia.test", management: "management.acme-reports.clavia.test" },
  created_at: "2026-12-16T10:00:00Z",
};
const SECRET = "bm90LWEtcmVhbC1zZWNyZXQtanVzdC1hbi1leGFtcGxl0";
const CREATED: CreatedTenant = {
  ...TENANT,
  bootstrap_client: { client_id: "Tq7wN2kP9xL4mR8vB3cZ6hJ1dF5gS0aY", client_secret: SECRET },
  invitation: "sent",
};

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);

  return data;
}

beforeEach(() => {
  navigation.refreshed = 0;
  navigation.redirected = [];
  context.tenants = {};
});

describe("creating a tenant", () => {
  it("sends the slug, the name and the administrator, and hands the bootstrap client to the dialog once", async () => {
    const create = vi.fn(async () => CREATED);
    context.tenants = { create };

    const state = await createTenant(
      IDLE,
      form({ slug: " Acme-Reports ", name: " Acme Reports ", administrator: " ada@acme.example " }),
    );

    expect(create).toHaveBeenCalledWith({
      slug: "acme-reports",
      name: "Acme Reports",
      administrator: { email: "ada@acme.example" },
    });
    expect(state).toMatchObject({
      status: "success",
      message: "Acme Reports created.",
      created: {
        tenantId: ID,
        name: "Acme Reports",
        issuer: "https://auth.acme-reports.clavia.test",
        clientId: "Tq7wN2kP9xL4mR8vB3cZ6hJ1dF5gS0aY",
        secret: SECRET,
        tokenEndpoint: "https://auth.acme-reports.clavia.test/oauth2/token",
        audience: "https://management.acme-reports.clavia.test/api/v1/",
        administrator: "ada@acme.example",
        invitation: "sent",
      },
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("asks for no administrator when none is given", async () => {
    const create = vi.fn(async () => ({ ...CREATED, invitation: null }));
    context.tenants = { create };

    const state = await createTenant(IDLE, form({ slug: "acme", name: "Acme", administrator: "" }));

    expect(create).toHaveBeenCalledWith({ slug: "acme", name: "Acme" });
    expect(state).toMatchObject({ status: "success", created: { administrator: null, invitation: null } });
  });

  it.each([
    ["ab", "At least 3 characters."],
    ["-acme", "It cannot start or end with a hyphen."],
    ["xn--acme", "Two hyphens cannot be its third and fourth characters."],
    ["acme_reports", "Only a to z, 0 to 9 and hyphens."],
  ])("refuses the slug %s before Clavia sees it", async (slug, message) => {
    const create = vi.fn(async () => CREATED);
    context.tenants = { create };

    const state = await createTenant(IDLE, form({ slug, name: "Acme", administrator: "" }));

    expect(create).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { slug: message } });
  });

  it("refuses an address that is not one", async () => {
    const state = await createTenant(IDLE, form({ slug: "acme", name: "Acme", administrator: "ada" }));

    expect(state).toMatchObject({ status: "error", fields: { administrator: "Enter an email address." } });
  });

  it("says, at the slug, that another tenant has it", async () => {
    context.tenants = {
      create: async () => {
        throw new ManagementError("conflict", "The slug is taken.");
      },
    };

    const state = await createTenant(IDLE, form({ slug: "acme", name: "Acme", administrator: "" }));

    expect(state).toMatchObject({
      status: "error",
      message: "Another tenant has the slug “acme”. Choose another.",
      fields: { slug: "Another tenant has the slug “acme”. Choose another." },
    });
    expect(state).not.toHaveProperty("created");
  });

  it("says, at the slug, a label Clavia keeps for itself", async () => {
    context.tenants = {
      create: async () => {
        throw new ManagementError("invalid", "The request was refused.", [
          { pointer: "/slug", parameter: null, detail: "“auth” is reserved." },
        ]);
      },
    };

    const state = await createTenant(IDLE, form({ slug: "auth", name: "Auth", administrator: "" }));

    expect(state).toMatchObject({ status: "error", fields: { slug: "“auth” is reserved." } });
  });
});

describe("renaming a tenant", () => {
  it("sends the name alone", async () => {
    const update = vi.fn(async () => ({ ...TENANT, name: "Acme Europe" }));
    context.tenants = { update };

    const state = await renameTenant(ID, IDLE, form({ name: " Acme Europe " }));

    expect(update).toHaveBeenCalledWith(ID, { name: "Acme Europe" });
    expect(state).toMatchObject({ status: "success", message: "Renamed Acme Europe." });
    expect(navigation.refreshed).toBe(1);
  });

  it("refuses an empty name, and one on two lines", async () => {
    expect(await renameTenant(ID, IDLE, form({ name: "  " }))).toMatchObject({ fields: { name: "Give it a name." } });
    expect(await renameTenant(ID, IDLE, form({ name: "Acme\nEurope" }))).toMatchObject({
      fields: { name: "One line, without control characters." },
    });
  });
});

describe("deleting a tenant", () => {
  it("deletes it, then goes back to the list", async () => {
    const remove = vi.fn(async () => {});
    context.tenants = { delete: remove };

    const state = await deleteTenant(ID);

    expect(remove).toHaveBeenCalledWith(ID);
    expect(state).toMatchObject({ status: "success", message: "Tenant deleted." });
    expect(navigation.redirected).toEqual(["/tenants"]);
  });

  it("stays, and says why, when Clavia refuses", async () => {
    context.tenants = {
      delete: async () => {
        throw new ManagementError("conflict", "The system tenant cannot be deleted.");
      },
    };

    const state = await deleteTenant(ID);

    expect(state).toMatchObject({ status: "error", message: "The system tenant cannot be deleted." });
    expect(navigation.redirected).toEqual([]);
  });
});

describe("naming a tenant's keys at the provider", () => {
  const ARN = "arn:aws:kms:eu-west-1:111122223333:key/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
  const KEYS = { signing: null, encryption: null, saml_signing: null, saml_encryption: null };
  const keysForm = (values: Record<string, string>) => {
    const data = new FormData();
    for (const [name, value] of Object.entries(values)) data.set(name, value);

    return data;
  };

  it("sends the kind's references, the next one null when blank and the retired ones a line each", async () => {
    const setKeys = vi.fn(async () => KEYS);
    context.tenants = { setKeys };

    const state = await setTenantKeys(
      ID,
      "signing",
      false,
      IDLE,
      keysForm({ "signing/active": ` ${ARN} `, "signing/next": "", "signing/retired": "key/a\n\n key/b " }),
    );

    expect(setKeys).toHaveBeenCalledWith(ID, { signing: { active: ARN, next: null, retired: ["key/a", "key/b"] } });
    expect(state).toMatchObject({ status: "success", message: "Signing keys saved." });
    expect(navigation.refreshed).toBe(1);
  });

  it("sends the SAML pair together", async () => {
    const setKeys = vi.fn(async () => KEYS);
    context.tenants = { setKeys };

    await setTenantKeys(
      ID,
      "saml",
      false,
      IDLE,
      keysForm({ "saml_signing/active": "key/sign", "saml_encryption/active": "key/decrypt" }),
    );

    expect(setKeys).toHaveBeenCalledWith(ID, {
      saml_signing: { active: "key/sign", next: null, retired: [] },
      saml_encryption: { active: "key/decrypt", next: null, retired: [] },
    });
  });

  it("asks for the move to be acknowledged the first time, there being no way back", async () => {
    const setKeys = vi.fn(async () => KEYS);
    context.tenants = { setKeys };

    const refused = await setTenantKeys(ID, "signing", true, IDLE, keysForm({ "signing/active": ARN }));
    const moved = await setTenantKeys(
      ID,
      "signing",
      true,
      IDLE,
      keysForm({ "signing/active": ARN, acknowledged: "on" }),
    );

    expect(refused).toMatchObject({ status: "error", fields: { acknowledged: "Confirm that there is no way back." } });
    expect(moved).toMatchObject({ status: "success", message: "Signing keys are now kept at the provider." });
    expect(setKeys).toHaveBeenCalledTimes(1);
  });

  it("refuses a reference no provider has, at its field, before Clavia sees it", async () => {
    const setKeys = vi.fn(async () => KEYS);
    context.tenants = { setKeys };

    const state = await setTenantKeys(
      ID,
      "encryption",
      false,
      IDLE,
      keysForm({ "encryption/active": "", "encryption/retired": "key/café" }),
    );

    expect(state).toMatchObject({
      status: "error",
      fields: {
        "encryption/active": "Encryption key: name the active key.",
        "encryption/retired": expect.stringContaining("one key version"),
      },
    });
    expect(setKeys).not.toHaveBeenCalled();
  });

  it("keeps Clavia's refusal of a reference at the member it points to", async () => {
    context.tenants = {
      setKeys: async () => {
        throw new ManagementError("invalid", "The request is refused.", [
          { pointer: "/signing/active", parameter: null, detail: "The provider refused this key." },
        ]);
      },
    };

    const state = await setTenantKeys(ID, "signing", false, IDLE, keysForm({ "signing/active": ARN }));

    expect(state).toMatchObject({ status: "error", fields: { "signing/active": "The provider refused this key." } });
  });
});
