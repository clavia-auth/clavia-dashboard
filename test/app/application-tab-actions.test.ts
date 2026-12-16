import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { ClientGrantsApi, ClientsApi } from "@/core/management/management-api";
import { Operator } from "@/core/operator";

// The actions run as they do in Next, with the operator and the Management API replaced by doubles, and Next's
// navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ refreshed: 0 }));
const context = vi.hoisted(() => ({
  clients: {} as Partial<ClientsApi>,
  clientGrants: {} as Partial<ClientGrantsApi>,
  userGrants: {} as Partial<ClientGrantsApi>,
}));

vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/config", () => ({ config: () => ({ clientId: "dashboard" }) }));
// The tenant the request is for: the system tenant, as these settings describe it.
vi.mock("@/server/site", () => ({ site: () => Promise.resolve({ clientId: "dashboard" }) }));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: ["update:clients", "update:client_grants"],
      data: null,
    } satisfies CurrentSession),
    api: { clients: context.clients, clientGrants: context.clientGrants, userGrants: context.userGrants },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { saveSignInMethods } = await import("@/app/(console)/applications/[clientId]/connections/actions");
const { saveApplicationClaims } = await import("@/app/(console)/applications/[clientId]/claims/actions");
const { saveLook, removeLogo } = await import("@/app/(console)/applications/[clientId]/branding/actions");
const { saveKeys, saveRequests } = await import("@/app/(console)/applications/[clientId]/signed-requests/actions");
const { setClientGrant, removeClientGrant } = await import("@/app/(console)/client-grant-actions");

const IDLE = { status: "idle" } as const;

function form(values: Record<string, string | File>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

function clients(overrides: Partial<ClientsApi> = {}) {
  const update = vi.fn<ClientsApi["update"]>(async () => ({}) as Awaited<ReturnType<ClientsApi["update"]>>);
  const replaceConnections = vi.fn<ClientsApi["replaceConnections"]>(async (_, names) => [...names]);
  const setLogo = vi.fn<ClientsApi["setLogo"]>(async () => {});
  const removeLogo = vi.fn<ClientsApi["removeLogo"]>(async () => {});
  context.clients = { update, replaceConnections, setLogo, removeLogo, ...overrides };

  return { update, replaceConnections, setLogo, removeLogo };
}

beforeEach(() => {
  navigation.refreshed = 0;
});

describe("saving the sign-in methods", () => {
  it("replaces them whole, each once", async () => {
    const { replaceConnections } = clients();

    const state = await saveSignInMethods("acme-reports", ["google", "acme-workforce", "google"]);

    expect(replaceConnections).toHaveBeenCalledWith("acme-reports", ["google", "acme-workforce"]);
    expect(state).toMatchObject({ status: "success", message: "Sign-in methods saved." });
    expect(navigation.refreshed).toBe(1);
  });

  it("says nobody can sign in once none is offered", async () => {
    clients();

    expect(await saveSignInMethods("acme-reports", [])).toMatchObject({
      status: "success",
      message: "Saved. It offers no sign-in method now: nobody can sign in to it.",
    });
  });

  it("shows Clavia's refusal", async () => {
    clients({
      replaceConnections: async () => {
        throw new ManagementError("invalid", "A connection does not exist.", [
          { pointer: "/connections/0", parameter: null, detail: "No such connection." },
        ]);
      },
    });

    expect(await saveSignInMethods("acme-reports", ["nope"])).toMatchObject({
      status: "error",
      fields: { connections: "No such connection." },
    });
  });
});

describe("saving the claims", () => {
  it("sends the rows as an application's mappings", async () => {
    const { update } = clients();

    const state = await saveApplicationClaims("acme-reports", [
      { name: "tenant", kind: "app_metadata", detail: "tenant", value: "", in: ["id_token"] },
      { name: "tier", kind: "constant", detail: "", value: '"gold"', in: ["id_token", "userinfo"] },
    ]);

    expect(update).toHaveBeenCalledWith("acme-reports", {
      claims: [
        { name: "tenant", source: "app_metadata.tenant", in: ["id_token"] },
        { name: "tier", source: "constant", value: "gold", in: ["id_token", "userinfo"] },
      ],
    });
    expect(state).toMatchObject({ status: "success", message: "Claims saved." });
  });

  it("refuses a claim that goes nowhere, under its row, before Clavia sees it", async () => {
    const { update } = clients();

    const state = await saveApplicationClaims("acme-reports", [
      { name: "tenant", kind: "app_metadata", detail: "tenant", value: "", in: [] },
    ]);

    expect(update).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { "claims/0": expect.stringContaining("where") } });
  });
});

describe("saving the look", () => {
  it("saves a changed colour, lower case, and nothing else", async () => {
    const { update, setLogo } = clients();

    const state = await saveLook("acme-reports", IDLE, form({ accent_color: "#1F4E8C", accent_before: "" }));

    expect(update).toHaveBeenCalledWith("acme-reports", { accent_color: "#1f4e8c" });
    expect(setLogo).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "success", message: "Colour saved." });
  });

  it("gives the pages Clavia's colour back when the field is emptied", async () => {
    const { update } = clients();

    const state = await saveLook("acme-reports", IDLE, form({ accent_color: "", accent_before: "#1f4e8c" }));

    expect(update).toHaveBeenCalledWith("acme-reports", { accent_color: null });
    expect(state).toMatchObject({ message: "Its pages use Clavia's colour again." });
  });

  it("uploads a logo as it is, leaving an unchanged colour alone", async () => {
    const { update, setLogo } = clients();
    const logo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "logo.png", { type: "image/png" });

    const state = await saveLook(
      "acme-reports",
      IDLE,
      form({ accent_color: "#1f4e8c", accent_before: "#1f4e8c", logo }),
    );

    expect(update).not.toHaveBeenCalled();
    expect(setLogo).toHaveBeenCalledWith("acme-reports", { type: "image/png", bytes: expect.any(ArrayBuffer) });
    expect(state).toMatchObject({ status: "success", message: "Logo saved." });
  });

  it("refuses an SVG, a colour that is not one and a save with nothing changed, before Clavia sees them", async () => {
    const { update, setLogo } = clients();
    const svg = new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" });

    expect(
      await saveLook("acme-reports", IDLE, form({ accent_color: "", accent_before: "", logo: svg })),
    ).toMatchObject({ status: "error", fields: { logo: "A logo is a PNG, JPEG or WebP image." } });
    expect(await saveLook("acme-reports", IDLE, form({ accent_color: "blue", accent_before: "" }))).toMatchObject({
      status: "error",
      fields: { accent_color: "A colour is # and six hexadecimal digits." },
    });
    expect(await saveLook("acme-reports", IDLE, form({ accent_color: "", accent_before: "" }))).toMatchObject({
      status: "error",
    });
    expect(update).not.toHaveBeenCalled();
    expect(setLogo).not.toHaveBeenCalled();
  });

  it("removes the logo", async () => {
    const { removeLogo: remove } = clients();

    expect(await removeLogo("acme-reports")).toMatchObject({ status: "success" });
    expect(remove).toHaveBeenCalledWith("acme-reports");
  });
});

describe("saving the keys", () => {
  const KEY = { kty: "EC", crv: "P-256", kid: "e2e-1", x: "MKBC", y: "4Etl" };

  it("registers a pasted key set", async () => {
    const { update } = clients();

    const state = await saveKeys("acme-reports", IDLE, form({ source: "keys", jwks: JSON.stringify(KEY) }));

    expect(update).toHaveBeenCalledWith("acme-reports", { jwks: { keys: [KEY] } });
    expect(state).toMatchObject({ status: "success", message: "Key saved." });
  });

  it("never sends a private key", async () => {
    const { update } = clients();

    const state = await saveKeys(
      "acme-reports",
      IDLE,
      form({ source: "keys", jwks: JSON.stringify({ ...KEY, d: "x" }) }),
    );

    expect(update).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { jwks: expect.stringContaining("private key") } });
  });

  it("reads them from an https URL, or removes them", async () => {
    const { update } = clients();

    await saveKeys("acme-reports", IDLE, form({ source: "url", jwks_uri: "https://app.example/jwks.json" }));
    expect(update).toHaveBeenLastCalledWith("acme-reports", { jwks_uri: "https://app.example/jwks.json" });

    expect(
      await saveKeys("acme-reports", IDLE, form({ source: "url", jwks_uri: "http://app.example/jwks.json" })),
    ).toMatchObject({ status: "error", fields: { jwks_uri: expect.any(String) } });

    await saveKeys("acme-reports", IDLE, form({ source: "none" }));
    expect(update).toHaveBeenLastCalledWith("acme-reports", { jwks: null, jwks_uri: null });
  });
});

describe("saving what Clavia requires and accepts", () => {
  it("sends what the card changed, and nothing else", async () => {
    const { update } = clients();

    const state = await saveRequests("acme-reports", IDLE, {
      require_signed_request_object: true,
      request_object_encryption_alg: "RSA-OAEP-256",
      request_object_encryption_enc: "A256GCM",
    });

    expect(update).toHaveBeenCalledWith("acme-reports", {
      require_signed_request_object: true,
      request_object_encryption_alg: "RSA-OAEP-256",
      request_object_encryption_enc: "A256GCM",
    });
    expect(state).toMatchObject({ message: "Saved. It must sign every authorization request now." });
  });

  it("clears what is left to any with null", async () => {
    const { update } = clients();

    const state = await saveRequests("acme-reports", IDLE, {
      request_object_signing_alg: null,
      request_object_encryption_alg: null,
      request_object_encryption_enc: null,
    });

    expect(update).toHaveBeenCalledWith("acme-reports", {
      request_object_signing_alg: null,
      request_object_encryption_alg: null,
      request_object_encryption_enc: null,
    });
    expect(state).toMatchObject({ message: "Requests saved." });
  });

  it("refuses a content encryption without an algorithm, as OpenID Connect registration does", async () => {
    const { update } = clients();

    const state = await saveRequests("acme-reports", IDLE, {
      request_object_encryption_alg: null,
      request_object_encryption_enc: "A256GCM",
    });

    expect(update).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { request_object_encryption_enc: expect.any(String) } });
  });

  it("refuses anything the card does not change", async () => {
    const { update } = clients();

    const state = await saveRequests("acme-reports", IDLE, { jwks: null });

    expect(update).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error" });
  });

  it("never requires the dashboard's own application to sign", async () => {
    const { update } = clients();

    const state = await saveRequests("dashboard", IDLE, { require_signed_request_object: true });

    expect(update).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", fields: { require_signed_request_object: expect.any(String) } });
  });
});

describe("a save refused because the application changed meanwhile (issue 256)", () => {
  const CHANGED = new ManagementError(
    "changed",
    "The client changed while this change was made: read it again and send it again.",
  );
  const SAID =
    "This application was changed while you were editing it, by another operator or by the application itself, so your changes were not saved. What is shown now is the application as it is, with your changes kept: review them and save again.";

  it.each([
    ["the requests", () => saveRequests("acme-reports", IDLE, { request_object_signing_alg: "ES256" })],
    ["the keys", () => saveKeys("acme-reports", IDLE, form({ source: "url", jwks_uri: "https://app.example/jwks" }))],
    ["the colour", () => saveLook("acme-reports", IDLE, form({ accent_color: "#1f4e8c", accent_before: "" }))],
    [
      "the claims",
      () =>
        saveApplicationClaims("acme-reports", [
          { name: "tier", kind: "constant", detail: "", value: '"gold"', in: ["id_token"] },
        ]),
    ],
  ])("reloads the page and says the changes are kept, for %s", async (_, save) => {
    const update = vi.fn<ClientsApi["update"]>(async () => Promise.reject(CHANGED));
    const { setLogo } = clients({ update });

    const state = await save();

    expect(update).toHaveBeenCalledTimes(1);
    expect(setLogo).not.toHaveBeenCalled();
    expect(navigation.refreshed).toBe(1);
    expect(state).toEqual({ status: "error", message: SAID, fields: {}, at: expect.any(Number), reloaded: true });
  });

  it("uploads no logo when the colour saved with it is refused, so both are sent again together", async () => {
    const { setLogo } = clients({ update: vi.fn<ClientsApi["update"]>(async () => Promise.reject(CHANGED)) });
    const logo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "logo.png", { type: "image/png" });

    const state = await saveLook("acme-reports", IDLE, form({ accent_color: "#1f4e8c", accent_before: "", logo }));

    expect(setLogo).not.toHaveBeenCalled();
    expect(state).toMatchObject({ status: "error", reloaded: true });
  });
});

describe("saving a grant from the APIs tab", () => {
  const grant = {
    client_id: "acme-reports",
    resource_server_id: "rs_reports",
    audience: "https://api.acme.example/reports",
    subject_type: "user" as const,
    is_system: false,
    scopes: ["read:reports"],
    grantable: ["read:reports"],
    created_at: "2026-12-12T10:00:00Z",
    updated_at: "2026-12-12T10:00:00Z",
  };

  it("writes a user grant for people and a client grant for itself, each scope once", async () => {
    const user = vi.fn<ClientGrantsApi["set"]>(async () => grant);
    const machine = vi.fn<ClientGrantsApi["set"]>(async () => ({ ...grant, subject_type: "client" }));
    context.userGrants = { set: user };
    context.clientGrants = { set: machine };

    expect(await setClientGrant("acme-reports", "rs_reports", ["read:reports", "read:reports"], "user")).toMatchObject({
      status: "success",
      message: "Access saved.",
    });
    expect(user).toHaveBeenCalledWith("acme-reports", "rs_reports", ["read:reports"]);
    expect(machine).not.toHaveBeenCalled();

    await setClientGrant("acme-reports", "rs_reports", [], "client");
    expect(machine).toHaveBeenCalledWith("acme-reports", "rs_reports", []);
  });

  it("removes one", async () => {
    const remove = vi.fn<ClientGrantsApi["remove"]>(async () => {});
    context.userGrants = { remove };

    expect(await removeClientGrant("acme-reports", "rs_reports", "user")).toMatchObject({ message: "Access removed." });
    expect(remove).toHaveBeenCalledWith("acme-reports", "rs_reports");
  });
});
