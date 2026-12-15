import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { ConnectionsApi, ProvisioningTokensApi } from "@/core/management/management-api";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0 }));
const context = vi.hoisted(() => ({
  connections: {} as Partial<ConnectionsApi>,
  provisioningTokens: {} as Partial<ProvisioningTokensApi>,
}));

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
      scopes: ["create:connections", "update:connections", "create:provisioning_tokens"],
      data: null,
    } satisfies CurrentSession),
    api: { connections: context.connections, provisioningTokens: context.provisioningTokens },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createConnection, issueProvisioningToken, setConnectionEnabled, updateConnection } =
  await import("@/app/(console)/connections/actions");

const IDLE = { status: "idle" } as const;
const PERSISTENT = "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

function connections() {
  const create = vi.fn<ConnectionsApi["create"]>(async () => ({}) as Awaited<ReturnType<ConnectionsApi["create"]>>);
  const update = vi.fn<ConnectionsApi["update"]>(async () => ({}) as Awaited<ReturnType<ConnectionsApi["update"]>>);
  context.connections = { create, update };

  return { create, update };
}

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
});

describe("adding a sign-in method", () => {
  it("adds a password pool, switched on, with its self-service switches, then opens its page", async () => {
    const { create } = connections();

    await createConnection(
      IDLE,
      form({ strategy: "database", name: "staff", display_name: "Staff accounts", allow_sign_up: "on" }),
    );

    expect(create).toHaveBeenCalledWith({
      strategy: "database",
      name: "staff",
      display_name: "Staff accounts",
      is_domain_connection: false,
      allow_sign_up: true,
      require_verified_email: false,
      is_enabled: true,
      require_provisioning: false,
    });
    expect(navigation.redirected).toEqual(["/connections/staff"]);
  });

  it("adds an OpenID Connect provider from its issuer, never with a pool's switches", async () => {
    const { create } = connections();

    await createConnection(
      IDLE,
      form({
        strategy: "oidc",
        name: "okta",
        display_name: "Okta",
        oidc_issuer: "https://acme.okta.com",
        oidc_client_id: "0oa1",
        oidc_client_secret: "not-a-real-secret",
        oidc_scope: "",
        is_domain_connection: "on",
      }),
    );

    expect(create).toHaveBeenCalledWith({
      strategy: "oidc",
      name: "okta",
      display_name: "Okta",
      is_domain_connection: true,
      oidc_issuer: "https://acme.okta.com",
      oidc_client_id: "0oa1",
      oidc_client_secret: "not-a-real-secret",
      oidc_scope: undefined,
      allow_sign_up: false,
      require_verified_email: false,
      is_enabled: true,
      require_provisioning: false,
    });
    expect(navigation.redirected).toEqual(["/connections/okta"]);
  });

  it("adds a SAML identity provider from its metadata URL, the attributes left empty not sent", async () => {
    const { create } = connections();

    await createConnection(
      IDLE,
      form({
        strategy: "saml",
        name: "acme-okta",
        display_name: "Okta — Acme staff",
        saml_metadata_url: "https://acme.okta.com/app/exk/sso/saml/metadata",
        saml_email_attribute: "email",
        saml_name_attribute: "displayName",
        saml_sign_requests: "on",
        saml_require_gcm: "on",
      }),
    );

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        strategy: "saml",
        name: "acme-okta",
        saml: {
          metadata_url: "https://acme.okta.com/app/exk/sso/saml/metadata",
          metadata: undefined,
          subject_attribute: undefined,
          name_id_format: PERSISTENT,
          email_attribute: "email",
          email_trusted: false,
          name_attribute: "displayName",
          given_name_attribute: undefined,
          family_name_attribute: undefined,
          sign_requests: true,
          require_encryption: false,
          require_gcm: true,
        },
      }),
    );
    expect(navigation.redirected).toEqual(["/connections/acme-okta"]);
  });

  it("refuses SAML metadata given both ways, or neither", async () => {
    const { create } = connections();
    const saml = { strategy: "saml", name: "acme", display_name: "Acme" };

    const both = await createConnection(
      IDLE,
      form({ ...saml, saml_metadata_url: "https://idp.example/metadata", saml_metadata: "<EntityDescriptor/>" }),
    );
    const neither = await createConnection(IDLE, form(saml));

    expect(both).toMatchObject({ status: "error", fields: { saml: expect.stringContaining("not both") } });
    expect(neither.status).toBe("error");
    expect(create).not.toHaveBeenCalled();
  });

  it("refuses the name of the page that adds one", async () => {
    const { create } = connections();

    const state = await createConnection(IDLE, form({ strategy: "database", name: "new", display_name: "New" }));

    expect(state).toMatchObject({ status: "error", fields: { name: expect.stringContaining("new") } });
    expect(create).not.toHaveBeenCalled();
  });
});

describe("saving a sign-in method's settings", () => {
  it("sends only the settings changed, as they are typed, and never switches it on or off", async () => {
    const { update } = connections();

    const state = await updateConnection("password", "database", IDLE, {
      display_name: " Customers ",
      offer_passkeys: true,
    });

    expect(update).toHaveBeenCalledWith("password", { display_name: "Customers", offer_passkeys: true });
    expect(state).toMatchObject({ status: "success", message: "Settings saved." });
    expect(navigation.refreshed).toBe(1);
  });

  it("refuses a setting its kind does not have, and whether it is on, before Clavia sees it", async () => {
    const { update } = connections();

    const foreign = await updateConnection("password", "database", IDLE, { oidc_issuer: "https://idp.example" });
    const switched = await updateConnection("password", "database", IDLE, { is_enabled: false });

    expect(update).not.toHaveBeenCalled();
    expect(foreign).toMatchObject({ status: "error" });
    expect(switched).toMatchObject({ status: "error" });
  });

  it("reloads the page and says why when it changed meanwhile, so the form keeps the changes over it (issue 256)", async () => {
    const { update } = connections();
    update.mockRejectedValueOnce(
      new ManagementError(
        "changed",
        "The connection changed while this change was made: read it again, send it again.",
      ),
    );

    const state = await updateConnection("password", "database", IDLE, { display_name: "Customers" });

    expect(navigation.refreshed).toBe(1);
    expect(state).toMatchObject({ status: "error", reloaded: true, fields: {} });
    expect(state.status === "error" ? state.message : "").toBe(
      "This sign-in method was changed while you were editing it, by another operator, so your changes were not saved. What is shown now is the sign-in method as it is, with your changes kept: review them and save again.",
    );
  });

  it("keeps any other conflict as it was: no reload, Clavia's words", async () => {
    const { update } = connections();
    update.mockRejectedValueOnce(new ManagementError("conflict", "Taken."));

    const state = await updateConnection("password", "database", IDLE, { display_name: "Customers" });

    expect(navigation.refreshed).toBe(0);
    expect(state).toMatchObject({ status: "error", message: "Taken." });
    expect(state).not.toHaveProperty("reloaded");
  });
});

describe("switching a sign-in method on or off", () => {
  it("says nothing was done, and reloads the page, when it changed meanwhile", async () => {
    const { update } = connections();
    update.mockRejectedValueOnce(new ManagementError("changed", "The connection changed."));

    const state = await setConnectionEnabled("password", false);

    expect(update).toHaveBeenCalledWith("password", { is_enabled: false });
    expect(navigation.refreshed).toBe(1);
    expect(state).toMatchObject({ status: "error", reloaded: true });
    expect(state.status === "error" ? state.message : "").toContain("switch it again if you still want to");
  });
});

describe("issuing a provisioning token", () => {
  it("hands the form the token, the base URL and the expiry, once", async () => {
    const issue = vi.fn<ProvisioningTokensApi["issue"]>(async () => ({
      id: "5b3a2f10-7d8e-4c11-a2b3-c4d5e6f7a8b9",
      connection: "password",
      description: "Entra ID",
      created_at: "2026-12-14T12:00:00Z",
      expires_at: "2027-12-14T12:00:00Z",
      expiring_soon: false,
      state: "active",
      revoked_at: null,
      subject_attribute: "externalId",
      addresses_trusted: false,
      delete_deactivates: false,
      token: "not-a-real-token-not-a-real-token-not-a-rea",
      base_url: "https://management.clavia.test/scim/v2",
    }));
    context.provisioningTokens = { issue };

    const state = await issueProvisioningToken(
      "password",
      false,
      IDLE,
      form({ description: "Entra ID", expires_in: "31536000" }),
    );

    expect(issue).toHaveBeenCalledWith({
      connection: "password",
      description: "Entra ID",
      expires_in: 31_536_000,
      subject_attribute: "externalId",
      addresses_trusted: false,
      delete_deactivates: false,
    });
    expect(state).toMatchObject({
      status: "success",
      issued: {
        token: "not-a-real-token-not-a-real-token-not-a-rea",
        baseUrl: "https://management.clavia.test/scim/v2",
        description: "Entra ID",
        expiresAt: "2027-12-14T12:00:00Z",
      },
    });
  });
});
