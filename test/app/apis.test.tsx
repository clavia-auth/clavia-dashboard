import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RoleListQuery } from "@/core/management/management-api";
import type {
  AuditEvent,
  Client,
  ClientGrant,
  ListedRole,
  ManagementScope,
  Page,
  ResourceServer,
  RoleWithPermissions,
} from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

import { client } from "../support/clients";
import { buttonsNamed, settledMarkup } from "../support/settled";

// The pages render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope), identity: { subject: "operator" } },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/claims-preview", () => ({ previewClaims: async () => ({ status: "idle" }) }));
vi.mock("@/server/audit-names", () => ({
  auditNames: async () => ({
    users: { "4a7c0e2b-0000-4000-8000-000000000001": "ada@acme.example" },
    clients: {},
    roles: {},
    resourceServers: {},
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/apis/rs_reports/permissions",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// The tabs' actions are "use server" modules: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/apis/actions", () => ({
  createApi: async () => IDLE,
  saveApiSettings: async () => IDLE,
  accessAtStake: async () => ({ stake: null, message: null }),
  deleteApi: async () => IDLE,
}));
vi.mock("@/app/(console)/apis/[apiId]/permissions/actions", () => ({ savePermissions: async () => IDLE }));
vi.mock("@/app/(console)/apis/[apiId]/claims/actions", () => ({ saveApiClaims: async () => IDLE }));
vi.mock("@/app/(console)/client-grant-actions", () => ({
  setClientGrant: async () => IDLE,
  removeClientGrant: async () => IDLE,
  setUserAccess: async () => IDLE,
}));

const { ApisList, factsOf } = await import("@/app/(console)/apis/apis-list");
const { default: ApisPage } = await import("@/app/(console)/apis/page");
const { default: ApiLayout } = await import("@/app/(console)/apis/[apiId]/layout");
const { default: SettingsPage } = await import("@/app/(console)/apis/[apiId]/page");
const { default: PermissionsPage } = await import("@/app/(console)/apis/[apiId]/permissions/page");
const { HoldersList, PermissionRemoval } = await import("@/app/(console)/apis/[apiId]/permissions/permissions-editor");
const { default: MachinePage } = await import("@/app/(console)/apis/[apiId]/applications/page");
const { default: PeoplePage } = await import("@/app/(console)/apis/[apiId]/user-access/page");
const { accessSwitch } = await import("@/app/(console)/apis/[apiId]/user-access/words");
const { default: ClaimsPage } = await import("@/app/(console)/apis/[apiId]/claims/page");
const { default: ActivityPage } = await import("@/app/(console)/apis/[apiId]/activity/page");
const { whatHappened } = await import("@/app/(console)/apis/[apiId]/activity/what-happened");
const { stopsOf } = await import("@/app/(console)/apis/[apiId]/api-actions");
const { accessAtStakeOf } = await import("@/app/(console)/apis/[apiId]/stake");
const { holdersOnApi } = await import("@/app/(console)/apis/[apiId]/data");

const REPORTS = {
  id: "rs_reports",
  identifier: "https://api.acme.example/reports",
  name: "Reports API",
  permissions: [
    { value: "read:reports", description: "Read reports" },
    { value: "export:reports", description: "Export reports as CSV" },
  ],
  is_system: false,
  enforce_policies: true,
  allow_skipping_consent: true,
  allow_openly_registered_clients: false,
  user_access: "granted",
  access_token_format: "jwt",
  mfa_policy: "optional",
  created_at: "2026-03-14T09:00:00Z",
  claims: [{ name: "team", source: "app_metadata.team" }],
} as ResourceServer;

const MANAGEMENT = {
  ...REPORTS,
  id: "rs_management",
  identifier: "https://management.acme.example/api/v1",
  name: "Management API",
  permissions: [{ value: "read:users", description: "Read users" }],
  is_system: true,
  user_access: "all",
  access_token_format: "opaque",
  claims: [],
} as ResourceServer;

const WEB = client({ client_id: "acme-reports", name: "Acme Reports" });
const JOB = client({ client_id: "billing-sync", name: "Billing sync", grant_types: ["client_credentials"] });
const MOBILE = client({ client_id: "acme-mobile", name: "Acme Mobile", client_type: "public" } as Partial<Client>);

const grant = (clientId: string, subject: "client" | "user", scopes: string[]): ClientGrant =>
  ({
    client_id: clientId,
    resource_server_id: REPORTS.id,
    audience: REPORTS.identifier,
    subject_type: subject,
    is_system: false,
    scopes,
    grantable: scopes,
    created_at: "2026-03-14T09:00:00Z",
    updated_at: "2026-03-14T09:00:00Z",
  }) as ClientGrant;

const ANALYST: RoleWithPermissions = {
  id: "r-analyst",
  name: "Analyst",
  description: "",
  provisionable: false,
  created_at: "2026-03-14T09:00:00Z",
  user_count: 12,
  permissions: [
    {
      resource_server_id: REPORTS.id,
      resource_server_identifier: REPORTS.identifier,
      value: "export:reports",
      description: "",
    },
  ],
};
const SUPPORT: ListedRole = {
  id: "r-support",
  name: "Support",
  description: "",
  provisionable: false,
  created_at: "2026-03-14T09:00:00Z",
  user_count: 5,
};
const listed = (role: RoleWithPermissions): ListedRole => ({
  id: role.id,
  name: role.name,
  description: role.description,
  provisionable: role.provisionable,
  created_at: role.created_at,
  user_count: role.user_count,
});

const page = <T,>(items: T[], total = items.length): Page<T> => ({ items, total, page: 1, per_page: 100 });
const html = async (rendered: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await rendered)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
const params = Promise.resolve({ apiId: REPORTS.id });

let api: ResourceServer = REPORTS;

beforeEach(() => {
  api = REPORTS;
  signedIn.scopes = [
    "read:resource_servers",
    "update:resource_servers",
    "delete:resource_servers",
    "read:client_grants",
    "update:client_grants",
    "read:clients",
    "read:roles",
    "read:users",
    "read:audit_events",
  ];
  signedIn.api = {
    resourceServers: { get: async () => api },
    clients: { list: async () => page([WEB, JOB, MOBILE]) },
    clientGrants: { onApi: async () => page([grant("billing-sync", "client", ["read:reports", "export:reports"])]) },
    userGrants: { onApi: async () => page([grant("acme-reports", "user", ["read:reports"])]) },
    // Clavia lists the roles on the API with their holders counted: their holders are never read.
    roles: {
      list: async ({ resourceServer }: RoleListQuery = {}) =>
        resourceServer === REPORTS.id ? page([listed(ANALYST)]) : page([]),
      get: async () => ANALYST,
      holders: async () => {
        throw new Error("A role's holders are counted by Clavia, never read.");
      },
    },
    auditEvents: { list: async () => page([]) },
  };
});

describe("the APIs list", () => {
  it("names each API with its audience, its permissions and its facts, the server's own as System", async () => {
    const markup = await html(<ApisList apis={page([REPORTS, MANAGEMENT])} search={undefined} canCreate />);

    expect(markup).toContain('href="/apis/rs_reports"');
    expect(markup).toContain("https://api.acme.example/reports");
    expect(markup).toContain(">Roles enforced<");
    expect(markup).toContain(">JWT<");
    expect(markup).toContain(">Only granted applications<");
    expect(markup).toContain('class="cl-badge cl-badge-outline">System<');
    expect(factsOf(MANAGEMENT)).toEqual([{ label: "System", outline: true }]);
  });

  it("says why it is empty, and the way back from a search", async () => {
    expect(await html(<ApisList apis={page([])} search="billing" canCreate />)).toContain(
      "No API's name or audience contains “billing”.",
    );
    const none = await html(<ApisList apis={page([])} search={undefined} canCreate={false} />);
    expect(none).toContain("No APIs yet");
    expect(none).toContain("create:resource_servers");
    expect(await html(<ApisList apis={page([])} search={undefined} canCreate />)).toContain(
      "Create the first, define its permissions, then decide who may get a token for it.",
    );
  });

  it("offers Create API once when there are none: the head's button, never the empty list's too", async () => {
    signedIn.scopes = ["read:resource_servers", "create:resource_servers"];
    signedIn.api = { resourceServers: { list: async () => page([]) } };

    const markup = await settledMarkup(ApisPage({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain("No APIs yet");
    expect(buttonsNamed(markup, "Create API")).toBe(1);
  });
});

describe("an API's header", () => {
  it("shows the audience, roles enforced, the token format and whom it admits, then the tabs with their counts", async () => {
    const markup = await html(ApiLayout({ params, children: null }));

    expect(markup).toContain(">Reports API</h1>");
    expect(markup).toContain("https://api.acme.example/reports");
    expect(markup).toContain(">Roles enforced<");
    expect(markup).toContain(">JWT access tokens<");
    expect(markup).toContain(">Only granted applications<");
    expect(markup).toMatch(/>Permissions<span class="cl-tab-count">2</);
    expect(markup).toMatch(/>Machine access<span class="cl-tab-count">1</);
    expect(markup).toMatch(/>Access for people<span class="cl-tab-count">1</);
    expect(markup).toMatch(/>Claims<span class="cl-tab-count">1</);
    expect(markup).toContain(">Authorization<");
    expect(markup).toContain(">Activity<");
    expect(markup).toContain(">More");
  });

  it("offers no More menu for the server's own API, nor its Claims and Authorization tabs", async () => {
    api = MANAGEMENT;
    const markup = await html(ApiLayout({ params, children: null }));

    expect(markup).toContain("API · The server's own");
    expect(markup).toContain(">Opaque access tokens<");
    expect(markup).not.toContain(">More");
    expect(markup).not.toContain(">Claims<");
    expect(markup).not.toContain(">Authorization<");
  });

  it("leaves out what the operator's roles cannot read", async () => {
    signedIn.scopes = ["read:resource_servers"];
    const markup = await html(ApiLayout({ params, children: null }));

    expect(markup).not.toContain(">Machine access<");
    expect(markup).not.toContain(">Activity<");
    expect(markup).not.toContain(">More");
  });
});

describe("deleting an API", () => {
  it("counts the applications that can get a token and the people holding a role on it, as Clavia counts them", async () => {
    const stake = await accessAtStakeOf(
      signedIn.api as never,
      { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) } as never,
      REPORTS,
    );

    // Billing sync as itself, Acme Reports for people; Acme Mobile holds no user grant on an API admitting only granted ones.
    expect(stake).toEqual({
      applications: { count: 2, complete: true },
      people: { kind: "counted", roles: 1, least: 12, most: 12 },
    });
    expect(stopsOf("Reports API", { status: "counted", stake })).toBe(
      "Tokens for Reports API: 2 applications and 12 people lose access.",
    );
  });

  it("reads every page of the API's roles, and gives the people as a range when there are several", async () => {
    const asked: RoleListQuery[] = [];
    const roles = Array.from({ length: 150 }, (_, index) => ({ ...SUPPORT, id: `r${index}`, user_count: index % 2 }));
    signedIn.api = {
      ...signedIn.api,
      roles: {
        list: async (query: RoleListQuery) => {
          asked.push(query);
          const start = ((query.page ?? 1) - 1) * (query.perPage ?? 100);
          return { ...page(roles.slice(start, start + (query.perPage ?? 100)), roles.length), page: query.page ?? 1 };
        },
      },
    };

    const stake = await accessAtStakeOf(
      signedIn.api as never,
      { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) } as never,
      REPORTS,
    );

    expect(asked.map((query) => [query.resourceServer, query.page])).toEqual([
      [REPORTS.id, 1],
      [REPORTS.id, 2],
    ]);
    expect(stake.people).toEqual({ kind: "counted", roles: 150, least: 1, most: 75 });
  });

  it("says anyone signing in loses it where roles are not enforced, and names what it cannot read", async () => {
    signedIn.scopes = ["read:resource_servers", "delete:resource_servers"];
    const stake = await accessAtStakeOf(
      signedIn.api as never,
      { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) } as never,
      { ...REPORTS, enforce_policies: false },
    );

    expect(stake).toEqual({ applications: { unknown: "read:clients" }, people: { kind: "anyone" } });
    expect(stopsOf("Reports API", { status: "counting" })).toBe("Tokens for Reports API. Counting who loses access…");
  });
});

describe("the Settings tab", () => {
  it("shows the basics and the tokens' settings, the audience fixed", async () => {
    const markup = await html(SettingsPage({ params }));

    expect(markup).toContain(">Basics<");
    expect(markup).toMatch(/readOnly="" [^>]*value="https:\/\/api\.acme\.example\/reports"/);
    expect(markup).toContain(">Enforce roles<");
    expect(markup).toContain(">Your applications skip consent<");
    expect(markup).toContain(">Accept unvetted applications<");
    expect(markup).toContain(">Token format<");
    expect(markup).toContain(">Sign-in strength<");
    expect(markup).not.toContain("Read only");
  });

  it("keeps the server's own policies off, and names the scope where it is read only", async () => {
    api = MANAGEMENT;
    signedIn.scopes = ["read:resource_servers"];
    const markup = await html(SettingsPage({ params }));

    expect(markup).not.toContain("Accept unvetted applications");
    expect(markup).toContain("never admits unvetted applications");
    expect(markup).toContain("update:resource_servers");
  });
});

describe("the Permissions tab", () => {
  it("edits the permissions as a table, and warns that removing one takes it from its holders", async () => {
    const markup = await html(PermissionsPage({ params }));

    expect(markup).toContain('aria-label="Permission 1 value"');
    expect(markup).toContain('value="export:reports"');
    expect(markup).toContain('aria-label="Remove export:reports"');
    expect(markup).toContain("Add permission");
    expect(markup).toContain("Removing a permission takes it from every role and grant that holds it");
  });

  it("lists who loses a removed permission, the roles with their holders and the grants, before saving", async () => {
    const markup = await html(
      <PermissionRemoval
        open
        pending={false}
        apiName="Reports API"
        removed={["export:reports"]}
        holders={{
          roles: {
            status: "read",
            items: [{ id: "r-analyst", name: "Analyst", values: ["export:reports"], holders: 12 }],
            complete: true,
          },
          grants: {
            status: "read",
            items: [
              { clientId: "billing-sync", name: "Billing sync", subject: "client", scopes: ["export:reports"] },
              { clientId: "acme-reports", name: "Acme Reports", subject: "user", scopes: ["read:reports"] },
            ],
            complete: true,
          },
        }}
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );

    expect(markup).toContain("Remove export:reports from Reports API?");
    expect(markup).toContain("Role <strong>Analyst</strong>, held by 12 people:");
    expect(markup).toContain("<strong>Billing sync</strong>, as itself:");
    expect(markup).not.toContain("Acme Reports");
    expect(markup).toContain("does not give it back to the roles");
    expect(markup).toContain("Remove and save");
  });

  it("says when nobody holds it, and what it could not read", async () => {
    const nobody = await html(
      <HoldersList
        removed={["read:reports"]}
        holders={{
          roles: { status: "read", items: [], complete: true },
          grants: { status: "read", items: [], complete: true },
        }}
      />,
    );
    expect(nobody).toContain("Nobody: no role or grant holds it.");

    const unread = await html(
      <HoldersList
        removed={["read:reports"]}
        holders={{
          roles: {
            status: "unread",
            reason: "Your roles do not grant read:roles, so the roles holding it are not listed.",
          },
          grants: { status: "read", items: [], complete: false },
        }}
      />,
    );
    expect(unread).toContain("read:roles");
    expect(unread).not.toContain("Nobody");
    expect(unread).toContain("Only the first 500 grants were read");
  });

  it("reads the roles Clavia lists on the API, each with what it holds there and how many hold it", async () => {
    signedIn.api = {
      ...signedIn.api,
      roles: {
        list: async ({ resourceServer }: RoleListQuery = {}) =>
          resourceServer === REPORTS.id ? page([listed(ANALYST), SUPPORT]) : page([]),
        get: async (roleId: string) =>
          roleId === ANALYST.id
            ? ANALYST
            : { ...SUPPORT, permissions: [{ ...ANALYST.permissions[0], value: "read:reports" }] },
      },
    };

    const holders = await holdersOnApi(REPORTS.id);

    expect(holders.roles).toEqual({
      status: "read",
      complete: true,
      items: [
        { id: "r-analyst", name: "Analyst", values: ["export:reports"], holders: 12 },
        { id: "r-support", name: "Support", values: ["read:reports"], holders: 5 },
      ],
    });
  });

  it("is read only for the server's own API, saying who keeps it up to date", async () => {
    api = MANAGEMENT;
    const markup = await html(PermissionsPage({ params }));

    expect(markup).toContain("bin/clavia management-api:register");
    expect(markup).not.toContain("Add permission");
    expect(markup).not.toContain("<input");
  });
});

describe("the Machine access tab", () => {
  it("gives one card per machine application, with its grant", async () => {
    const markup = await html(MachinePage({ params }));

    expect(markup).toContain(">Machine access</h2>");
    expect(markup).toContain('aria-label="Authorize Billing sync"');
    expect(markup).not.toContain('aria-label="Authorize Acme Reports"');
  });
});

describe("the Access for people tab", () => {
  it("offers every application or only granted ones, then one card per application acting for people", async () => {
    const markup = await html(PeoplePage({ params }));

    expect(markup).toContain("Who may act for people");
    expect(markup).toMatch(/type="radio"[^>]*checked="" value="granted"/);
    expect(markup).toContain(">Every application<");
    expect(markup).toContain('aria-label="Authorize Acme Reports"');
    expect(markup).toContain('aria-label="Authorize Acme Mobile"');
    expect(markup).not.toContain('aria-label="Authorize Billing sync"');
  });

  it("gives the shell command for the server's own API", async () => {
    api = MANAGEMENT;
    const markup = await html(PeoplePage({ params }));

    expect(markup).toContain("bin/clavia apis:user-access https://management.acme.example/api/v1 granted");
    expect(markup).not.toContain('type="radio"');
  });

  it("says, before admitting only granted applications, which are refused and what is revoked", () => {
    const words = accessSwitch("granted", { name: "Reports API", jwt: true }, ["Acme Mobile"]);

    expect(words.title).toBe("Admit only granted applications to Reports API?");
    expect(words.steps).toContain("Acme Mobile holds no user grant here, and is refused before anyone signs in.");
    expect(words.stops).toContain("Acme Mobile, for people, on Reports API.");
    expect(words.stops).toContain("a JWT they already hold stays good until it expires");
    expect(words.confirmLabel).toBe("Admit only granted");

    expect(accessSwitch("granted", { name: "Reports API", jwt: false }, []).steps).toContain(
      "Every application acting for people here holds a user grant: none is refused.",
    );
  });

  it("says, before admitting every application again, that the grants stop limiting them and are kept", () => {
    const words = accessSwitch("all", { name: "Reports API", jwt: false }, ["Acme Mobile"]);

    expect(words.title).toBe("Admit every application to Reports API?");
    expect(words.steps).toContain("The user grants below are kept, but no longer read.");
    expect(words.stops).toContain("not only those ticked");
    expect(words.keeps).toContain("read again once you admit only granted applications");
    expect(words.confirmLabel).toBe("Admit every application");
  });
});

describe("the Claims tab", () => {
  it("lists the claims as a table, with a preview from a real person", async () => {
    const markup = await html(ClaimsPage({ params }));

    expect(markup).toContain("What access tokens for Reports API carry about the person");
    expect(markup).toContain(">team<");
    expect(markup).toContain("Save claims");
  });

  it("names the API's scope where it is read only, and takes none for the server's own API", async () => {
    signedIn.scopes = ["read:resource_servers"];
    expect(await html(ClaimsPage({ params }))).toContain("update:resource_servers");

    api = MANAGEMENT;
    expect(await html(ClaimsPage({ params }))).toContain("The server's own API takes no custom claims");
  });
});

describe("the Activity tab", () => {
  const event = (type: string, details: Record<string, unknown>) =>
    ({
      id: `${type}-1`,
      type,
      occurred_at: "2026-03-14T09:00:00Z",
      outcome: "success",
      actor: { kind: "person", user_id: "4a7c0e2b-0000-4000-8000-000000000001", client_id: null },
      target: { type: "resource_server", id: REPORTS.id },
      details,
      client_address: null,
      user_agent: null,
    }) as unknown as AuditEvent;

  it("says what was done to the API, in words", () => {
    expect(whatHappened(event("resource_server.created", { identifier: REPORTS.identifier }))).toBe(
      "Created, for the audience https://api.acme.example/reports",
    );
    expect(whatHappened(event("resource_server.updated", { fields: ["access_token_format", "user_access"] }))).toBe(
      "Changed its token format and which applications may act for people",
    );
    expect(whatHappened(event("resource_server.authorization_disabled", { store_deleted: true }))).toBe(
      "Fine-grained authorization turned off, and its store deleted",
    );
  });

  it("lists the API's events newest first, with the audit log filtered on it", async () => {
    signedIn.api = {
      ...signedIn.api,
      auditEvents: { list: async () => page([event("resource_server.updated", { fields: ["permissions"] })]) },
    };
    const markup = await html(ActivityPage({ params }));

    expect(markup).toContain("Changed its permissions");
    expect(markup).toContain("ada@acme.example");
    expect(markup).toContain('href="/audit?target_type=resource_server&target_id=rs_reports"');
  });

  it("names the scope it needs", async () => {
    signedIn.scopes = ["read:resource_servers"];
    expect(await html(ActivityPage({ params }))).toContain("read:audit_events");
  });
});
