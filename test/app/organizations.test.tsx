import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ManagementScope, Organization, Page, Role, User } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

import { settledMarkup } from "../support/settled";

// The pages render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/organizations",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// The actions are "use server" modules: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/organizations/actions", () => ({
  createOrganization: async () => IDLE,
  updateOrganization: async () => IDLE,
  updateOrganizationMetadata: async () => IDLE,
  deleteOrganization: async () => IDLE,
  addMembers: async () => IDLE,
  removeMember: async () => IDLE,
  replaceMemberRoles: async () => IDLE,
  saveOrganizationLook: async () => IDLE,
  removeOrganizationLogo: async () => IDLE,
}));
vi.mock("@/app/(console)/find-people", () => ({ findUsers: async () => [] }));

const { default: OrganizationsPage } = await import("@/app/(console)/organizations/page");
const { OrganizationsList } = await import("@/app/(console)/organizations/organizations-list");
const { default: OrganizationLayout } = await import("@/app/(console)/organizations/[organizationId]/layout");
const { default: SettingsPage } = await import("@/app/(console)/organizations/[organizationId]/page");
const { default: MembersPage } = await import("@/app/(console)/organizations/[organizationId]/members/page");
const { default: OrganizationBrandingPage } =
  await import("@/app/(console)/organizations/[organizationId]/branding/page");
const { default: MemberRolesPage } =
  await import("@/app/(console)/organizations/[organizationId]/members/[userId]/page");

const ID = "org_K4q8Zt2Lm6Xp9Wd3";
const INITECH: Organization = {
  id: ID,
  name: "initech",
  display_name: "Initech",
  metadata: { plan: "enterprise" },
  created_at: "2026-12-16T10:00:00Z",
};
const ADA = { id: "3f8e2d1c-5b4a-4c9e-8d7f-6a5b4c3d2e1f", name: "Ada Lovelace", email: "ada@initech.example" } as User;
const AUDITORS = { id: "rol_Auditors000000000", name: "Auditors", description: "Read the reports" } as Role;
const page = <T,>(items: T[]): Page<T> => ({ items, total: items.length, page: 1, per_page: 25 });

const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replace(/<span class="cl-verbatim-keep">([^<]*)<\/span>/g, "$1")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const ALL: ManagementScope[] = [
  "read:organizations",
  "create:organizations",
  "update:organizations",
  "delete:organizations",
  "read:users",
  "read:roles",
  "update:roles",
  "read:audit_events",
  "read:branding",
  "update:branding",
];
const params = Promise.resolve({ organizationId: ID });
const searchParams = Promise.resolve({});

beforeEach(() => {
  signedIn.scopes = [...ALL];
  signedIn.api = {
    organizations: {
      list: async () => page([INITECH]),
      get: async () => INITECH,
      members: async () => page([ADA]),
      memberRoles: async () => [AUDITORS],
    },
    users: { get: async () => ADA },
    roles: { list: async () => page([AUDITORS]) },
  };
});

describe("the organizations list", () => {
  it("has its head with Create organization once, and the organizations it streams", async () => {
    const markup = await settledMarkup(OrganizationsPage({ searchParams }));

    expect(markup).toContain('<h1 class="cl-head-title">Organizations</h1>');
    expect(markup.match(/Create organization<\/button>/g)).toHaveLength(1);
    expect(markup).toContain("Initech");
  });

  it("offers no Create without create:organizations, and is restricted without read:organizations", async () => {
    signedIn.scopes = ["read:organizations"];
    expect(await settledMarkup(OrganizationsPage({ searchParams }))).not.toContain("Create organization");

    signedIn.scopes = [];
    expect(await html(OrganizationsPage({ searchParams }))).toContain("read:organizations");
  });

  it("lists each one by its display name and name, opening its page", async () => {
    const markup = await html(<OrganizationsList organizations={page([INITECH])} search={undefined} canCreate />);

    expect(markup).toContain(`<a href="/organizations/${ID}">Initech<span class="cl-sub cl-mono">initech</span>`);
  });

  it("says when the search matches nothing, and when there are none yet", async () => {
    const none = await html(<OrganizationsList organizations={page([])} search="zzz" canCreate />);
    expect(none).toContain("No organization's name contains “zzz”.");
    expect(none).toContain('href="/organizations"');

    const empty = await html(<OrganizationsList organizations={page([])} search={undefined} canCreate />);
    expect(empty).toContain("No organizations yet");
    expect(empty).not.toContain("<button");
  });
});

describe("an organization's page", () => {
  it("names it, its id and its name, with More to delete it and its two tabs", async () => {
    const markup = await html(OrganizationLayout({ params, children: null }));

    expect(markup).toContain('<span class="cl-head-kind">Organization</span>');
    expect(markup).toContain('<h1 class="cl-head-title">Initech</h1>');
    expect(markup).toContain(ID);
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain(`href="/organizations/${ID}/members"`);
  });

  it("offers no deletion without delete:organizations, and is restricted without read:organizations", async () => {
    signedIn.scopes = ["read:organizations"];
    expect(await html(OrganizationLayout({ params, children: null }))).not.toContain('aria-haspopup="menu"');

    signedIn.scopes = [];
    expect(await html(OrganizationLayout({ params, children: null }))).toContain("read:organizations");
  });

  it("edits its name, display name and metadata, read only without update:organizations", async () => {
    const markup = await html(SettingsPage({ params }));
    expect(markup).toContain('name="name"');
    expect(markup).toContain('name="display_name"');
    expect(markup).toContain('name="metadata"');
    expect(markup).toContain("Save organization");
    expect(markup).toContain(`/audit?target_type=organization&amp;target_id=${ID}`);

    signedIn.scopes = ["read:organizations"];
    const readOnly = await html(SettingsPage({ params }));
    expect(readOnly).not.toContain("Save organization");
    expect(readOnly).toContain('<code class="cl-word">update:organizations</code>');
  });
});

describe("an organization's members", () => {
  it("lists each, with their roles in it and Remove…, and Add members…", async () => {
    const markup = await html(MembersPage({ params, searchParams }));

    expect(markup).toContain(`href="/users/${ADA.id}"`);
    expect(markup).toContain(`href="/organizations/${ID}/members/${ADA.id}"`);
    expect(markup).toContain("Remove…");
    expect(markup).toContain("Add members…");
  });

  it("offers neither Add nor Remove without update:organizations, and no Add without read:users", async () => {
    signedIn.scopes = ["read:organizations", "update:organizations"];
    const noUsers = await html(MembersPage({ params, searchParams }));
    expect(noUsers).not.toContain("Add members…");
    expect(noUsers).toContain("Remove…");

    signedIn.scopes = ["read:organizations"];
    const readOnly = await html(MembersPage({ params, searchParams }));
    expect(readOnly).not.toContain("Remove…");
    expect(readOnly).not.toContain(`/members/${ADA.id}"`);
  });

  it("shows a member's roles within it, with Change roles…, read only without update:roles", async () => {
    const memberParams = Promise.resolve({ organizationId: ID, userId: ADA.id });
    const markup = await html(MemberRolesPage({ params: memberParams }));
    expect(markup).toContain("Ada Lovelace's roles in Initech");
    expect(markup).toContain("Auditors");
    expect(markup).toContain("Change roles…");

    signedIn.scopes = ["read:organizations", "read:roles"];
    const readOnly = await html(MemberRolesPage({ params: memberParams }));
    expect(readOnly).not.toContain("Change roles…");
    expect(readOnly).toContain('<code class="cl-word">update:roles</code>');
  });
});

describe("an organization's look", () => {
  beforeEach(() => {
    signedIn.api = {
      ...signedIn.api,
      branding: {
        organization: async () => ({
          display_name: "Initech",
          accent_color: "#1f2a44",
          page_background: { light: null, dark: null },
          logo_version: null,
        }),
        get: async () => ({
          display_name: "Acme",
          accent_color: "#0f766e",
          page_background: { light: "#f7f4ee", dark: null },
          logo_version: "3f1c2a9b8d7e6f50",
          css_version: null,
        }),
      },
    };
  });

  it("edits its colour, backgrounds and logo, never a name, falling back to the tenant's look", async () => {
    const markup = await html(OrganizationBrandingPage({ params }));

    expect(markup).not.toContain('name="display_name"');
    expect(markup).toContain('value="#1f2a44"');
    expect(markup).toContain('<span class="cl-likeness-brand">Initech</span>');
    // The tenant's light background and logo show where the organization sets none.
    expect(markup).toContain("background:#f7f4ee");
    expect(markup).toContain('src="/dashboard/branding/logo?v=3f1c2a9b8d7e6f50"');
    expect(markup).toContain("Empty: the tenant's own.");
    expect(markup).toContain("Save look");
  });

  it("is a tab with read:branding, and restricted without it", async () => {
    expect(await html(OrganizationLayout({ params, children: null }))).toContain(
      `href="/organizations/${ID}/branding"`,
    );

    signedIn.scopes = ["read:organizations"];
    expect(await html(OrganizationLayout({ params, children: null }))).not.toContain("/branding");
    expect(await html(OrganizationBrandingPage({ params }))).toContain("read:branding");
  });
});
