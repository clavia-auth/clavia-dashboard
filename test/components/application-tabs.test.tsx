import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  byWhom,
  eventMark,
  whatHappened,
  type ApplicationActivityNames,
} from "@/app/(console)/applications/[clientId]/activity/what-happened";
import { userGrantExplanation } from "@/app/(console)/applications/[clientId]/apis/words";
import { SignInLikeness } from "@/app/(console)/applications/[clientId]/branding/sign-in-likeness";
import { methodsChange, names } from "@/app/(console)/applications/[clientId]/connections/methods";
import { accentContrast, contrastRatio } from "@/core/branding";
import { droppedNames } from "@/core/claims/claims";
import type {
  AuditEvent,
  Client,
  ClientGrant,
  Connection,
  ManagementScope,
  ResourceServer,
} from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const navigation = vi.hoisted(() => ({ redirected: [] as string[] }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope), identity: { subject: "operator" } },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/config", () => ({ config: () => ({ clientId: "dashboard" }) }));
// The tenant the request is for: the system tenant, as these settings describe it.
vi.mock("@/server/site", () => ({ site: () => Promise.resolve({ clientId: "dashboard" }) }));
vi.mock("@/server/claims-preview", () => ({ previewClaims: async () => ({ status: "idle" }) }));
vi.mock("@/server/audit-names", () => ({
  auditNames: async () => ({
    users: { "4a7c0e2b-0000-4000-8000-000000000001": "grace@acme.example" },
    clients: {},
    roles: {},
    resourceServers: {},
  }),
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  permanentRedirect: (path: string) => {
    navigation.redirected.push(path);
  },
}));
// The tabs' actions are "use server" modules: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/applications/[clientId]/connections/actions", () => ({
  saveSignInMethods: async () => IDLE,
}));
vi.mock("@/app/(console)/applications/[clientId]/claims/actions", () => ({
  saveApplicationClaims: async () => IDLE,
}));
vi.mock("@/app/(console)/applications/[clientId]/branding/actions", () => ({
  saveLook: async () => IDLE,
  removeLogo: async () => IDLE,
}));
vi.mock("@/app/(console)/applications/[clientId]/signed-requests/actions", () => ({
  saveKeys: async () => IDLE,
  saveRequests: async () => IDLE,
}));
vi.mock("@/app/(console)/client-grant-actions", () => ({
  setClientGrant: async () => IDLE,
  removeClientGrant: async () => IDLE,
  setUserAccess: async () => IDLE,
}));

const CLIENT = {
  client_id: "acme-reports",
  name: "Acme Reports",
  client_type: "confidential",
  token_endpoint_auth_method: "client_secret_basic",
  redirect_uris: ["https://reports.acme.example/callback"],
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  post_logout_redirect_uris: [],
  is_first_party: true,
  connections: ["acme-workforce", "google"],
  backchannel_logout_uri: null,
  backchannel_logout_session_required: true,
  require_pkce: true,
  mfa_policy: "optional",
  require_pushed_authorization_requests: false,
  dpop_bound_access_tokens: false,
  accent_color: "#1f4e8c",
  initiate_login_uri: null,
  jwks: {
    keys: [{ kty: "EC", crv: "P-256", kid: "rep-2026", x: "f83O", y: "x_FE", alg: "ES256", use: "sig" }],
  },
  request_object_signing_alg: null,
  request_object_encryption_alg: null,
  request_object_encryption_enc: null,
  require_signed_request_object: false,
  jwks_uri: null,
  logo_version: null,
  registration: null,
  claims: [{ name: "tenant", source: "app_metadata.tenant", in: ["id_token", "userinfo"] }],
  created_at: "2026-03-14T09:00:00Z",
  updated_at: "2026-03-14T09:00:00Z",
} as unknown as Client;

const connection = (overrides: Partial<Connection>): Connection =>
  ({
    name: "acme-workforce",
    display_name: "Acme staff",
    strategy: "database",
    is_enabled: true,
    usable: true,
    configured: true,
    is_domain_connection: false,
    ...overrides,
  }) as Connection;

const CONNECTIONS = [
  connection({}),
  connection({ name: "google", display_name: "Google", strategy: "social" }),
  connection({ name: "github", display_name: "GitHub", strategy: "social", usable: false, configured: false }),
  connection({ name: "customers", display_name: "Customers", is_enabled: false }),
];

const REPORTS = {
  id: "rs_reports",
  identifier: "https://api.acme.example/reports",
  name: "Reports API",
  permissions: [
    { value: "read:reports", description: "Read reports" },
    { value: "export:reports", description: "Export reports as CSV" },
  ],
  is_system: false,
  allow_openly_registered_clients: false,
  user_access: "granted",
  access_token_format: "jwt",
} as unknown as ResourceServer;

const MANAGEMENT = {
  ...REPORTS,
  id: "rs_management",
  identifier: "https://management.acme.example/api/v1",
  name: "Management API",
  permissions: [{ value: "read:users", description: "Read users" }],
  is_system: true,
  user_access: "all",
} as unknown as ResourceServer;

const GRANT: ClientGrant = {
  client_id: "acme-reports",
  resource_server_id: "rs_reports",
  audience: REPORTS.identifier,
  subject_type: "user",
  is_system: false,
  scopes: ["read:reports"],
  grantable: ["read:reports"],
  created_at: "2026-12-12T10:00:00Z",
  updated_at: "2026-12-12T10:00:00Z",
};

const page = <T,>(items: T[]) => ({ items, total: items.length, page: 1, per_page: 100 });

const params = Promise.resolve({ clientId: CLIENT.client_id });
const html = async (rendered: Promise<React.ReactElement>) =>
  renderToStaticMarkup(await rendered)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

let client: Client = CLIENT;

beforeEach(() => {
  client = CLIENT;
  navigation.redirected = [];
  signedIn.scopes = [
    "read:clients",
    "update:clients",
    "read:connections",
    "read:client_grants",
    "update:client_grants",
    "read:resource_servers",
    "read:users",
    "read:audit_events",
  ];
  signedIn.api = {
    clients: { get: async () => client },
    connections: { list: async () => CONNECTIONS },
    resourceServers: { list: async () => page([REPORTS, MANAGEMENT]) },
    clientGrants: { ofClient: async () => page([]) },
    userGrants: { ofClient: async () => page([GRANT]) },
    auditEvents: { list: async () => page([]) },
  };
});

describe("a sign-in method's state, as an application's tab says it", () => {
  it("says what saving the switches adds and takes away, and when it leaves nothing", () => {
    const change = methodsChange(CONNECTIONS, ["acme-workforce", "google"], new Set(["google", "github"]));
    expect(change.added.map((each) => each.name)).toEqual(["github"]);
    expect(change.removed.map((each) => each.name)).toEqual(["acme-workforce"]);
    expect(change.none).toBe(false);
    expect(change.noneWorks).toBe(false);

    expect(methodsChange(CONNECTIONS, ["google"], new Set()).none).toBe(true);
  });

  it("knows when what is offered cannot sign anyone in", () => {
    expect(methodsChange(CONNECTIONS, [], new Set(["github", "customers"])).noneWorks).toBe(true);
    expect(methodsChange(CONNECTIONS, [], new Set()).noneWorks).toBe(false);
  });

  it("names the methods in a sentence", () => {
    expect(names([])).toBe("");
    expect(names([{ display_name: "Google" }])).toBe("Google");
    expect(names([{ display_name: "Google" }, { display_name: "GitHub" }, { display_name: "Okta" }])).toBe(
      "Google, GitHub and Okta",
    );
  });
});

describe("the Sign-in methods tab", () => {
  it("lists every method with its kind, its state and a switch, offered ones on", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/connections/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("What the sign-in page of Acme Reports offers");
    expect(markup).toContain(">Password pool<");
    expect(markup).toContain(">Needs setup<");
    expect(markup).toContain("Switched off for every application");
    expect(markup).toMatch(/aria-label="Offer Google" checked=""/);
    expect(markup).not.toMatch(/aria-label="Offer GitHub" checked=""/);
    expect(markup).toContain("Save sign-in methods");
  });

  it("names the scope that changing it needs, and offers no switch, to an operator without it", async () => {
    signedIn.scopes = ["read:clients", "read:connections"];
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/connections/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("update:clients");
    expect(markup).not.toContain('role="switch"');
    expect(markup).toContain(">Offered<");
    expect(markup).not.toContain("Save sign-in methods");
  });

  it("says a third-party application offers the domain methods", async () => {
    client = { ...CLIENT, is_first_party: false };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/connections/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("The domain sign-in methods");
    expect(markup).not.toContain('role="switch"');
  });
});

describe("the APIs tab", () => {
  it("gives one card per API for people, a system API's with the shell command and no switch", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/apis/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain(">For people<");
    expect(markup).not.toContain(">For itself<");
    expect(markup).toContain('aria-label="Authorize Reports API"');
    expect(markup).toMatch(/type="checkbox" checked=""\/><span><span class="cl-mono">read:reports/);
    expect(markup).toContain("admits only granted applications");
    expect(markup).toContain("Granted from the server's shell only");
    expect(markup).toContain(
      'bin/clavia clients:grant acme-reports --audience https://management.acme.example/api/v1 --for-people --scope "read:users"',
    );
    expect(markup).not.toContain('aria-label="Authorize Management API"');
  });

  it("shows a machine application's grants for itself", async () => {
    client = { ...CLIENT, grant_types: ["client_credentials"] };
    signedIn.api = { ...signedIn.api, userGrants: { ofClient: async () => page([]) } };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/apis/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain(">For itself<");
    expect(markup).not.toContain(">For people<");
    expect(markup).toContain(
      "bin/clavia clients:grant acme-reports --audience https://management.acme.example/api/v1 --scope",
    );
  });

  it("is read only, naming the scope, without update:client_grants", async () => {
    signedIn.scopes = signedIn.scopes.filter((scope) => scope !== "update:client_grants");
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/apis/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("update:client_grants");
    expect(markup).not.toContain('role="switch"');
    expect(markup).toContain(">Authorized<");
  });

  it("explains whether the API reads a user grant", () => {
    expect(userGrantExplanation({ name: "Reports API", user_access: "granted" }, "Acme Reports", true)).toContain(
      "admits only granted applications",
    );
    expect(userGrantExplanation({ name: "Reports API", user_access: "all" }, "Acme Reports", true)).toContain(
      "does not read this grant yet",
    );
    expect(userGrantExplanation({ name: "Reports API", user_access: "granted" }, "Acme Reports", false)).toContain(
      "does not accept such applications",
    );
  });
});

describe("the Claims tab", () => {
  it("lists the claims in a table, with where each comes from and goes, and a preview with a real person", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/claims/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain('<span class="cl-mono cl-strong">tenant</span>');
    expect(markup).toContain("Application metadata");
    expect(markup).toContain(">ID token<");
    expect(markup).toContain(">Userinfo<");
    expect(markup).toContain('aria-label="Edit tenant"');
    expect(markup).toContain("Add a claim…");
    expect(markup).toContain("Save claims");
    expect(markup).toContain("Preview with a real person");
    expect(markup).toContain("Their address");
  });

  it("is refused for a third-party application", async () => {
    client = { ...CLIENT, is_first_party: false };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/claims/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("A third-party application takes no custom claims");
    expect(markup).not.toContain("Save claims");
  });

  it("names the scopes it needs to an operator without them", async () => {
    signedIn.scopes = ["read:clients"];
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/claims/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("update:clients");
    expect(markup).toContain("read:users");
    expect(markup).not.toContain("Save claims");
    expect(markup).not.toContain("Their address");
  });

  it("knows which claims a change takes away", () => {
    expect(droppedNames([{ name: "tenant" }, { name: "plan" }], [{ name: "plan" }, { name: "region" }])).toEqual([
      "tenant",
    ]);
    expect(droppedNames([{ name: "tenant" }], [{ name: " tenant " }])).toEqual([]);
  });
});

describe("the Branding tab", () => {
  it("shows the colour with the text Clavia puts on it, and the sign-in card wearing it", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/branding/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain('value="#1f4e8c"');
    expect(markup).toMatch(/Clavia puts white text on it, a contrast of \d+\.\d:1/);
    expect(markup).toContain("Sign in to Acme Reports");
    expect(markup).toContain("background:#1f4e8c;color:#ffffff");
    expect(markup).toContain("Save look");
    expect(markup).not.toContain("Clavia shows none of it");
    // The logo is chosen through the design system's picker, still sent as the form's logo.
    expect(markup).toMatch(/<input[^>]*type="file"[^>]*class="cl-file-input"[^>]*name="logo"/);
    expect(markup).toMatch(/>Choose (?:a|another) logo…<\/label>/);
    expect(markup).toContain("No file chosen");
  });

  it("says Clavia shows none of it for an application nobody checked", async () => {
    client = { ...CLIENT, registration: { access: "open" } } as unknown as Client;
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/branding/page");

    expect(await html(Page({ params }))).toContain("Clavia shows none of it");
  });

  it("is read only, naming the scope, without update:clients", async () => {
    signedIn.scopes = ["read:clients"];
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/branding/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("update:clients");
    expect(markup).not.toContain("Save look");
  });

  it("draws Clavia's mark in the likeness when there is no logo, and dark text on a pale colour", () => {
    const markup = renderToStaticMarkup(<SignInLikeness name="Acme Reports" accent="#f9e27d" logo={null} />);

    expect(markup).toContain("cl-likeness-mark");
    expect(markup).toContain("color:#12211a");
  });

  it("works out the contrast as WCAG does, never rounding up past what is true", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21);
    expect(contrastRatio("#ffffff", "#ffffff")).toBe(1);
    expect(accentContrast("#2d6a4f")).toEqual({ text: "#ffffff", name: "White", ratio: "6.3:1" });
    expect(accentContrast("#f9e27d").name).toBe("Dark");
  });
});

describe("the Signed requests tab", () => {
  it("says the application signs and Clavia verifies, and lists its keys", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/signed-requests/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("Acme Reports signs its request objects with private keys it keeps");
    expect(markup).toContain("Clavia verifies each one with these public keys");
    expect(markup).toContain(">rep-2026<");
    expect(markup).toContain(">EC P-256<");
    expect(markup).toContain(">ES256<");
    expect(markup).toContain("Require signed requests");
    expect(markup).toContain("Encryption algorithm");
    expect(markup).toContain("Clavia decrypts with its own key");
    expect(markup).not.toContain("request objects it sends");
  });

  it("shows where the keys are read from when they are published", async () => {
    client = { ...CLIENT, jwks: null, jwks_uri: "https://reports.acme.example/jwks.json" };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/signed-requests/page");

    expect(await html(Page({ params }))).toContain("https://reports.acme.example/jwks.json");
  });

  it("keeps the dashboard's own application from being required to sign", async () => {
    client = { ...CLIENT, client_id: "dashboard" };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/signed-requests/page");

    expect(await html(Page({ params }))).toContain("This is the dashboard's own application");
  });

  it("is reached from the Keys tab's old address", async () => {
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/keys/page");
    await Page({ params });

    expect(navigation.redirected).toEqual(["/applications/acme-reports/signed-requests"]);
  });
});

describe("the Activity tab", () => {
  const names: ApplicationActivityNames = {
    users: { "4a7c0e2b-0000-4000-8000-000000000001": "grace@acme.example", op: "ada@acme.example" },
    clients: { dashboard: "Dashboard" },
  };
  const event = (overrides: Partial<AuditEvent>): AuditEvent => ({
    id: "e1",
    type: "token.issued",
    occurred_at: "2026-12-14T09:12:00Z",
    outcome: "success",
    actor: {
      kind: "person",
      user_id: "4a7c0e2b-0000-4000-8000-000000000001",
      client_id: "acme-reports",
      provisioning_token_id: null,
    },
    target: { type: "user", id: "4a7c0e2b-0000-4000-8000-000000000001" },
    details: {},
    client_address: null,
    user_agent: null,
    ...overrides,
  });
  const byOperator = {
    actor: { kind: "person", user_id: "op", client_id: "dashboard", provisioning_token_id: null },
    target: { type: "client", id: "acme-reports" },
  } as const;

  it("says what token it was issued, for whom and how", () => {
    expect(
      whatHappened(
        event({
          details: {
            grant_type: "authorization_code",
            audience: "https://api.acme.example/reports",
            scope: "read:reports",
            refreshable: true,
          },
        }),
        names,
      ),
    ).toBe(
      "Access token for https://api.acme.example/reports, for grace@acme.example (after a sign-in), with a refresh token",
    );
    expect(
      whatHappened(
        event({
          actor: { kind: "application", user_id: null, client_id: "acme-reports", provisioning_token_id: null },
          target: { type: "client", id: "acme-reports" },
          details: { grant_type: "client_credentials", audience: "https://api.acme.example/reports" },
        }),
        names,
      ),
    ).toBe("Access token for https://api.acme.example/reports, as itself");
  });

  it("says what was changed on it, and by whom", () => {
    const changed = event({ ...byOperator, type: "client.updated", details: { fields: ["name", "redirect_uris"] } });
    expect(whatHappened(changed, names)).toBe("Changed name, redirect_uris");
    expect(byWhom(changed, "acme-reports", names)).toBe("By ada@acme.example");
    expect(
      whatHappened(
        event({ ...byOperator, type: "client.updated", details: { fields: ["connections"], connections: [] } }),
        names,
      ),
    ).toBe("Sign-in methods: none offered");
    expect(
      whatHappened(
        event({ ...byOperator, type: "client.updated", details: { fields: ["logo"], removed: true } }),
        names,
      ),
    ).toBe("Logo removed");
    expect(
      whatHappened(
        event({
          ...byOperator,
          type: "client.granted",
          details: { audience: "https://api.acme.example/reports", scope: "read:reports", subject_type: "user" },
        }),
        names,
      ),
    ).toBe("Granted https://api.acme.example/reports, for people: read:reports");
  });

  it("names the system actor Clavia: a shell command or the server on its own, nobody in the dashboard", () => {
    const system = { kind: "system", user_id: null, client_id: null, provisioning_token_id: null } as const;
    expect(byWhom(event({ ...byOperator, actor: system, type: "client.updated" }), "acme-reports", names)).toBe(
      "By Clavia",
    );
  });

  it("marks a replayed refresh token as needing attention", () => {
    const replay = event({
      type: "token.refresh_replayed",
      outcome: "failure",
      actor: { kind: "anonymous", user_id: null, client_id: "acme-reports", provisioning_token_id: null },
    });
    expect(eventMark(replay)).toMatchObject({ kind: "state", state: "attention" });
    expect(whatHappened(replay, names)).toBe("A refresh token was presented twice: its family is revoked");
    expect(byWhom(replay, "acme-reports", names)).toBeNull();
  });

  it("lists the events newest first, with the audit log filtered on the application", async () => {
    const older = event({ id: "e1", occurred_at: "2026-12-13T09:00:00Z", details: { grant_type: "refresh_token" } });
    const newer = event({
      ...byOperator,
      id: "e2",
      type: "client.secret_rotated",
      occurred_at: "2026-12-14T09:00:00Z",
    });
    signedIn.api = {
      ...signedIn.api,
      auditEvents: {
        list: async (query: { clientId?: string }) => page(query.clientId !== undefined ? [older, newer] : [newer]),
      },
    };
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/activity/page");
    const markup = await html(Page({ params }));

    expect(markup.indexOf("Client secret rotated")).toBeLessThan(markup.indexOf("Access token, for sign-in only"));
    expect(markup.match(/Client secret rotated: the old one/g)).toHaveLength(1);
    expect(markup).toContain('href="/audit?client_id=acme-reports"');
    expect(markup).toContain('href="/audit?target_type=client&target_id=acme-reports"');
  });

  it("is left out for an operator who cannot read the audit trail", async () => {
    signedIn.scopes = ["read:clients"];
    const { default: Page } = await import("@/app/(console)/applications/[clientId]/activity/page");

    expect(await html(Page({ params }))).toContain("read:audit_events");
  });
});
