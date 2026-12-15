import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import RoleActivityPage from "@/app/(console)/roles/[roleId]/activity/page";
import { whatHappened } from "@/app/(console)/roles/[roleId]/activity/what-happened";
import RoleHoldersPage from "@/app/(console)/roles/[roleId]/holders/page";
import RoleLayout from "@/app/(console)/roles/[roleId]/layout";
import RoleSettingsPage from "@/app/(console)/roles/[roleId]/page";
import RolePermissionsPage from "@/app/(console)/roles/[roleId]/permissions/page";
import RolesPage from "@/app/(console)/roles/page";
import { RolesList } from "@/app/(console)/roles/roles-list";
import {
  changeBarText,
  fromPermissionKey,
  holdersPhrase,
  namesList,
  permissionChanges,
  permissionKey,
  systemApisHeld,
} from "@/app/(console)/roles/words";
import { TooltipProvider } from "@/components/ui/tooltip";
import type {
  AuditEvent,
  ManagementScope,
  Page,
  ResourceServer,
  Role,
  RoleWithPermissions,
  User,
} from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

import { buttonsNamed, settledMarkup } from "../support/settled";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope), identity: { subject: "operator" } },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/roles/6c1d0e2f-3a4b-4c5d-8e9f-0a1b2c3d4e5f/holders",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(console)/roles/actions", () => {
  const action = async () => IDLE;
  return {
    createRole: action,
    updateRole: action,
    saveRolePermissions: action,
    giveRole: action,
    takeRole: action,
    deleteRole: action,
    findUsers: async () => [],
  };
});

const ROLE: RoleWithPermissions = {
  id: "6c1d0e2f-3a4b-4c5d-8e9f-0a1b2c3d4e5f",
  name: "Support agent",
  description: "Reads accounts to help their owners",
  provisionable: false,
  created_at: "2026-03-14T09:00:00Z",
  permissions: [
    {
      resource_server_id: "rs_reports",
      resource_server_identifier: "https://reports.acme.example",
      value: "read:reports",
      description: "Read reports",
    },
  ],
};

function resourceServer(changes: Partial<ResourceServer>): ResourceServer {
  return {
    id: "rs_reports",
    identifier: "https://reports.acme.example",
    name: "Reports API",
    permissions: [
      { value: "read:reports", description: "Read reports" },
      { value: "write:reports", description: "Write reports" },
    ],
    is_system: false,
    enforce_policies: true,
    allow_skipping_consent: false,
    allow_openly_registered_clients: false,
    user_access: "all",
    access_token_format: "opaque",
    mfa_policy: "optional",
    created_at: "2026-03-14T09:00:00Z",
    claims: [],
    ...changes,
  } as ResourceServer;
}

const REPORTS = resourceServer({});
const MANAGEMENT = resourceServer({
  id: "rs_management",
  identifier: "https://management.acme.example/api/v1/",
  name: "Clavia Management API",
  permissions: [{ value: "read:users", description: "Read users" }],
  is_system: true,
});
const EMPTY_API = resourceServer({
  id: "rs_empty",
  name: "Billing API",
  identifier: "https://billing",
  permissions: [],
});

const ADA: User = {
  id: "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f",
  connection: "password",
  email: "ada@acme.example",
  email_verified: true,
  is_active: true,
  has_password: true,
  password_changed_at: null,
  mfa_enrolled: false,
  passkey_count: 0,
  name: "Ada Lovelace",
  given_name: null,
  family_name: null,
  nickname: null,
  picture: null,
  locale: null,
  created_at: "2026-01-15T10:00:00Z",
  updated_at: "2026-01-15T10:00:00Z",
  app_metadata: {},
};

const page = <T,>(items: T[], total = items.length): Page<T> => ({ items, total, page: 1, per_page: 25 });
const params = Promise.resolve({ roleId: ROLE.id });
// The console's providers give the tooltips of RelativeTime their context.
const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(<TooltipProvider>{await element}</TooltipProvider>)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

let role: RoleWithPermissions;
let holders: Page<User>;
let apis: Page<ResourceServer>;
let events: Page<AuditEvent>;

beforeEach(() => {
  signedIn.scopes = ["read:roles", "update:roles", "delete:roles", "read:users", "read:resource_servers"];
  role = ROLE;
  holders = page([ADA], 12);
  apis = page([REPORTS, MANAGEMENT]);
  events = page([]);
  signedIn.api = {
    roles: {
      get: async () => role,
      holders: async (_: string, query?: { perPage?: number }) =>
        query?.perPage === 1 ? { ...holders, items: holders.items.slice(0, 1), per_page: 1 } : holders,
    },
    resourceServers: {
      list: async () => apis,
      get: async (id: string) => apis.items.find((api) => api.id === id),
    },
    auditEvents: { list: async () => events },
    users: { get: async () => ADA },
  };
});

describe("a role's permissions as keys", () => {
  it("tell the same value of two APIs apart, and come back whole", () => {
    const reports = { resource_server_id: "rs_reports", value: "read:reports" };
    const billing = { resource_server_id: "rs_billing", value: "read:reports" };

    expect(permissionKey(reports)).not.toBe(permissionKey(billing));
    expect(fromPermissionKey(permissionKey(reports))).toEqual(reports);
  });

  it("say what ticking and unticking changed", () => {
    expect(permissionChanges(new Set(["a", "b"]), new Set(["b", "c"]))).toEqual({ added: ["c"], removed: ["a"] });
    expect(permissionChanges(new Set(["a"]), new Set(["a"]))).toEqual({ added: [], removed: [] });
  });
});

describe("what the change bar says", () => {
  it("counts the changes and says the holders get an addition in their next token", () => {
    expect(changeBarText("Support agent", 12, { added: ["a"], removed: [] })).toEqual({
      title: "1 unsaved change: 1 added",
      body: "Support agent's 12 holders get it in their next token. Tokens issued before keep their scopes until they expire.",
    });
  });

  it("says who loses a removal, unless another role grants it", () => {
    expect(changeBarText("Support agent", 1, { added: [], removed: ["a", "b"] }).body).toBe(
      "The one person holding Support agent loses them from their next token, unless another of their roles grants them. Tokens issued before keep their scopes until they expire.",
    );
  });

  it("speaks of one permission as it", () => {
    expect(changeBarText("Support agent", 4, { added: [], removed: ["a"] }).body).toMatch(
      /^Support agent's 4 holders lose it from their next token, unless another of their roles grants it\./,
    );
  });

  it("says both at once", () => {
    const text = changeBarText("Support agent", 3, { added: ["a"], removed: ["b"] });

    expect(text.title).toBe("2 unsaved changes: 1 added, 1 removed");
    expect(text.body).toMatch(/^Support agent's 3 holders get the new ones and lose the others/);
  });

  it("says nobody's token changes when nobody holds the role, and speaks of its holders when the count is unknown", () => {
    expect(changeBarText("Support agent", 0, { added: ["a"], removed: [] }).body).toBe(
      "Nobody holds Support agent yet, so saving changes no one's token.",
    );
    expect(changeBarText("Support agent", null, { added: ["a"], removed: [] }).body).toMatch(
      /^Support agent's holders get it/,
    );
  });

  it("writes a count of holders in words", () => {
    expect(holdersPhrase(0)).toBe("nobody");
    expect(holdersPhrase(1)).toBe("1 holder");
    expect(holdersPhrase(1204)).toBe("1,204 holders");
    expect(holdersPhrase(null)).toBe("its holders");
  });
});

describe("what keeps a directory from granting a role", () => {
  it("is a permission on a system API, named", () => {
    const held = [{ resource_server_id: "rs_management", value: "read:users" }, ...ROLE.permissions];

    expect(systemApisHeld(held, [REPORTS, MANAGEMENT])).toEqual(["Clavia Management API"]);
    expect(systemApisHeld(ROLE.permissions, [REPORTS, MANAGEMENT])).toEqual([]);
    expect(namesList(["A", "B", "C"])).toBe("A, B and C");
  });
});

describe("the roles list", () => {
  const roleRow = (changes: Partial<Role> = {}): Role => ({ ...ROLE, ...changes });

  it("opens a role by its name, its description under it, and notes a directory may grant it", async () => {
    const markup = await html(
      <RolesList roles={page([roleRow({ provisionable: true })])} search={undefined} canCreate />,
    );

    for (const column of ["Role", "Notes", "Created"]) {
      expect(markup).toContain(`<th scope="col">${column}</th>`);
    }
    expect(markup).toContain(
      `<a href="/roles/${ROLE.id}">Support agent<span class="cl-sub">Reads accounts to help their owners</span></a>`,
    );
    expect(markup).toContain('<span class="cl-badge cl-badge-outline">Directory may grant it</span>');
  });

  it("says there are none yet, what to do for who may, and the scope it takes for who may not", async () => {
    expect(await html(<RolesList roles={page([])} search={undefined} canCreate />)).toMatch(
      /No roles yet.*Create the first, choose the permissions it grants/,
    );
    const readOnly = await html(<RolesList roles={page([])} search={undefined} canCreate={false} />);
    expect(readOnly).toContain("create:roles");
  });

  it("offers Create role once when there are none: the head's button, never the empty list's too", async () => {
    signedIn.scopes = ["read:roles", "create:roles"];
    signedIn.api = { roles: { list: async () => page([]) } };

    const markup = await settledMarkup(RolesPage({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain("No roles yet");
    expect(buttonsNamed(markup, "Create role")).toBe(1);
  });

  it("says a search found nothing, with the way back", async () => {
    const markup = await html(<RolesList roles={page([])} search="auditor" canCreate />);

    expect(markup).toContain("No match");
    expect(markup).toContain("“auditor”");
    expect(markup).toContain('href="/roles"');
  });
});

describe("a role's page", () => {
  it("names the kind, the role, its ID, and counts its permissions and holders", async () => {
    const markup = await html(RoleLayout({ params, children: null }));

    expect(markup).toContain('<span class="cl-head-kind">Role</span>');
    expect(markup).toContain('<h1 class="cl-head-title">Support agent</h1>');
    expect(markup).toContain(ROLE.id);
    expect(markup).toMatch(/Permissions<span class="cl-tab-count">1<\/span>/);
    expect(markup).toMatch(/Holders<span class="cl-tab-count">12<\/span>/);
    expect(markup).toContain("More");
  });

  it("shows Activity only to who may read the audit log, and More only to who may delete", async () => {
    expect(await html(RoleLayout({ params, children: null }))).not.toContain("Activity");

    signedIn.scopes = ["read:roles", "read:audit_events"];
    const markup = await html(RoleLayout({ params, children: null }));
    expect(markup).toContain("Activity");
    expect(markup).not.toContain('aria-haspopup="menu"');
  });

  it("notes a role a directory may grant", async () => {
    role = { ...ROLE, provisionable: true };

    expect(await html(RoleLayout({ params, children: null }))).toContain("Directory may grant it");
  });
});

describe("a role's settings", () => {
  it("say which SCIM group gives it", async () => {
    const markup = await html(RoleSettingsPage({ params }));

    expect(markup).toContain("A SCIM group named exactly “Support agent” gives this role to its members.");
    expect(markup).toContain("Save role");
  });

  it("keep a directory from granting a role that holds a Management API permission, and say why", async () => {
    role = {
      ...ROLE,
      permissions: [
        ...ROLE.permissions,
        {
          resource_server_id: "rs_management",
          resource_server_identifier: MANAGEMENT.identifier,
          value: "read:users",
          description: "Read users",
        },
      ],
    };
    const markup = await html(RoleSettingsPage({ params }));

    expect(markup).toMatch(/role="switch"[^>]*disabled=""/);
    expect(markup).toContain("it grants permissions on Clavia Management API, which no directory may give");
  });

  it("are read only, saying which scope changing them needs", async () => {
    signedIn.scopes = ["read:roles"];
    const markup = await html(RoleSettingsPage({ params }));

    expect(markup).toContain("Read only");
    expect(markup).toContain("update:roles");
    expect(markup).not.toContain("Save role");
  });
});

describe("a role's permissions", () => {
  it("are one card per API, with its audience, whether it enforces roles, and what the role grants ticked", async () => {
    apis = page([REPORTS, resourceServer({ id: "rs_open", name: "Open API", enforce_policies: false }), EMPTY_API]);
    const markup = await html(RolePermissionsPage({ params }));

    expect(markup).toContain('<h2 class="cl-card-title">Reports API</h2>');
    expect(markup).toContain('<span class="cl-id-value">https://reports.acme.example</span>');
    expect(markup).toContain("Enforces roles");
    expect(markup).toContain("Does not enforce roles");
    expect(markup).toMatch(/type="checkbox" checked=""\/><span><code class="cl-mono">read:reports<\/code>/);
    expect(markup).toMatch(/type="checkbox"\/><span><code class="cl-mono">write:reports<\/code>/);
    expect(markup).toContain("This API defines no permission yet");
    // Nothing changed yet: no change bar.
    expect(markup).not.toContain("unsaved");
  });

  it("say a role a directory may grant cannot hold a Management API permission", async () => {
    role = { ...ROLE, provisionable: true };
    const markup = await html(RolePermissionsPage({ params }));

    expect(markup).toContain("Not for a role a directory may grant");
    expect(markup).toMatch(
      /<fieldset class="cl-fieldset" disabled=""><legend class="cl-sr-only">Permissions of Clavia Management API/,
    );
  });

  it("say where the first page of APIs stops, and that the rest of what the role grants is kept", async () => {
    apis = { ...page([MANAGEMENT]), total: 140 };
    const markup = await html(RolePermissionsPage({ params }));

    expect(markup).toContain("The first 1 of 140 APIs, newest first");
    expect(markup).toContain(
      "The role also grants 1 permission on APIs not shown here. Saving keeps them as they are.",
    );
  });

  it("are read only, saying which scope changing them needs", async () => {
    signedIn.scopes = ["read:roles", "read:resource_servers"];
    const markup = await html(RolePermissionsPage({ params }));

    expect(markup).toContain("Read only");
    expect(markup).not.toContain("Choose all");
  });
});

describe("a role's holders", () => {
  it("open each person, with a way to take the role from them and to add more", async () => {
    const markup = await html(RoleHoldersPage({ params, searchParams: Promise.resolve({}) }));

    expect(markup).toContain(`<a href="/users/${ADA.id}">Ada Lovelace<span class="cl-sub">ada@acme.example</span></a>`);
    expect(markup).toContain('aria-label="Take Support agent from Ada Lovelace…"');
    expect(markup).toContain("Add holders…");
    expect(markup).toContain("1–12 of 12");
  });

  it("offer no change to who cannot make one", async () => {
    signedIn.scopes = ["read:roles"];
    const markup = await html(RoleHoldersPage({ params, searchParams: Promise.resolve({}) }));

    expect(markup).not.toContain("Take away");
    expect(markup).not.toContain("Add holders");
  });

  it("say nobody holds it", async () => {
    holders = page([]);

    expect(await html(RoleHoldersPage({ params, searchParams: Promise.resolve({}) }))).toContain("Nobody holds it");
  });
});

describe("a role's activity", () => {
  const event = (changes: Partial<AuditEvent>): AuditEvent => ({
    id: "e1",
    type: "role.updated",
    occurred_at: "2026-12-14T09:00:00Z",
    outcome: "success",
    actor: { kind: "person", user_id: ADA.id, client_id: null, provisioning_token_id: null },
    target: { type: "role", id: ROLE.id },
    details: {},
    client_address: null,
    user_agent: null,
    ...changes,
  });

  it("says what each event did, in words", () => {
    expect(whatHappened(event({ type: "role.created", details: { name: "Support" } }))).toBe("Created as “Support”");
    expect(whatHappened(event({ details: { fields: ["name", "permissions", "provisionable"] } }))).toBe(
      "Changed its name, permissions and whether a directory may grant it",
    );
    expect(whatHappened(event({ type: "role.deleted", details: {} }))).toBe("Deleted");
  });

  it("names who acted as every list does: a person by their address, Clavia, someone not signed in", async () => {
    signedIn.scopes = [...signedIn.scopes, "read:audit_events"];
    const nobody = { user_id: null, client_id: null, provisioning_token_id: null } as const;
    events = page([
      event({}),
      event({ id: "e2", actor: { kind: "system", ...nobody } }),
      event({ id: "e3", actor: { kind: "anonymous", ...nobody } }),
    ]);
    const markup = await html(RoleActivityPage({ params }));

    expect(markup).toContain(`<td>${ADA.email}</td>`);
    expect(markup).toContain("<td>Clavia</td>");
    expect(markup).toContain("<td>Someone not signed in</td>");
  });

  it("lists the role's events and opens the audit log filtered on it", async () => {
    signedIn.scopes = [...signedIn.scopes, "read:audit_events"];
    events = page([event({ details: { fields: ["permissions"] } })], 40);
    const markup = await html(RoleActivityPage({ params }));

    expect(markup).toContain("Changed its permissions");
    expect(markup).toContain(ADA.email);
    expect(markup).toContain(`href="/audit?target_type=role&amp;target_id=${ROLE.id}"`);
    expect(markup).toContain("The latest 1 of 40 events.");
  });
});
