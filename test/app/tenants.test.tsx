import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ManagementScope, Page, Tenant } from "@/core/management/schemas";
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
  usePathname: () => "/tenants",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// The actions are a "use server" module: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/tenants/actions", () => ({
  createTenant: async () => IDLE,
  renameTenant: async () => IDLE,
  deleteTenant: async () => IDLE,
  setTenantKeys: async () => IDLE,
}));
// Whether the instance keeps the system tenant's keys at a provider: its own lists answer `409` then.
const lists = vi.hoisted(() => ({
  signing: "listed" as "listed" | "elsewhere",
  saml: "listed" as "listed" | "elsewhere",
}));
vi.mock("@/app/(console)/keys/data", () => ({
  signingKeys: async () => ({ kind: lists.signing, keys: [], message: "" }),
  samlKeys: async () => ({ kind: lists.saml, keys: [], message: "" }),
}));

const { default: TenantsPage } = await import("@/app/(console)/tenants/page");
const { TenantsList } = await import("@/app/(console)/tenants/tenants-list");
const { TenantSecretDialog } = await import("@/app/(console)/tenants/tenant-secret-dialog");
const { default: TenantPage } = await import("@/app/(console)/tenants/[tenantId]/page");
const { TenantKeysCard } = await import("@/app/(console)/tenants/[tenantId]/tenant-keys-card");

const ID = "8d1f4b6e-2a7c-4e93-b5d0-6c3a9f1e7b24";
const ACME: Tenant = {
  id: ID,
  slug: "acme-reports",
  name: "Acme Reports",
  system: false,
  issuer: "https://auth.acme-reports.clavia.test",
  hosts: { auth: "auth.acme-reports.clavia.test", management: "management.acme-reports.clavia.test" },
  created_at: "2026-12-16T10:00:00Z",
};
const SYSTEM: Tenant = {
  id: "00000000-0000-4000-8000-000000000000",
  slug: null,
  name: "System",
  system: true,
  issuer: "https://auth.clavia.test",
  hosts: { auth: "auth.clavia.test", management: "management.clavia.test" },
  created_at: "2026-01-05T09:00:00Z",
};
const page = (items: Tenant[]): Page<Tenant> => ({ items, total: items.length, page: 1, per_page: 25 });

// Verbatim keeps a hyphen with the character after it, in a span of its own: read as the text it shows.
const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replace(/<span class="cl-verbatim-keep">([^<]*)<\/span>/g, "$1")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const ALL: ManagementScope[] = [
  "read:tenants",
  "create:tenants",
  "update:tenants",
  "delete:tenants",
  "read:audit_events",
  "read:signing_keys",
];
const searchParams = Promise.resolve({});

beforeEach(() => {
  signedIn.scopes = [...ALL];
  signedIn.api = {
    tenants: { list: async () => page([ACME, SYSTEM]), get: async () => ACME },
  };
});

describe("the tenants list", () => {
  it("has its head with Create tenant once, and the tenants it streams", async () => {
    const markup = await settledMarkup(TenantsPage({ searchParams }));

    expect(markup).toContain('<h1 class="cl-head-title">Tenants</h1>');
    expect(markup.match(/Create tenant<\/button>/g)).toHaveLength(1);
    expect(markup).toContain("Acme Reports");
  });

  it("offers no Create tenant without create:tenants, and is restricted without read:tenants", async () => {
    signedIn.scopes = ["read:tenants"];
    expect(await settledMarkup(TenantsPage({ searchParams }))).not.toContain("Create tenant");

    signedIn.scopes = [];
    expect(await html(TenantsPage({ searchParams }))).toContain("read:tenants");
  });

  it("lists each tenant: name and slug, issuer, hosts, created; the system tenant said so", async () => {
    const markup = await html(<TenantsList tenants={page([ACME, SYSTEM])} search={undefined} />);

    expect(markup).toContain(`<a href="/tenants/${ID}">Acme Reports<span class="cl-sub cl-mono">acme-reports</span>`);
    expect(markup).toContain("https://auth.acme-reports.clavia.test");
    expect(markup).toContain("management.acme-reports.clavia.test");
    expect(markup).toContain("No slug: the instance's own");
    expect(markup).toContain('<span class="cl-badge cl-badge-outline">System</span>');
  });

  it("says when the search matches nothing, with the way back", async () => {
    const markup = await html(<TenantsList tenants={page([])} search="zzz" />);

    expect(markup).toContain("No match");
    expect(markup).toContain("No tenant's slug or name contains “zzz”.");
    expect(markup).toContain('href="/tenants"');
  });
});

describe("a new tenant's secret", () => {
  const created = {
    tenantId: ID,
    name: "Acme Reports",
    issuer: ACME.issuer,
    clientId: "Tq7wN2kP9xL4mR8vB3cZ6hJ1dF5gS0aY",
    secret: "bm90LWEtcmVhbC1zZWNyZXQtanVzdC1hbi1leGFtcGxl0",
    tokenEndpoint: "https://auth.acme-reports.clavia.test/oauth2/token",
    audience: "https://management.acme-reports.clavia.test/api/v1/",
    administrator: "ada@acme.example",
    invitation: "sent" as const,
  };

  it("is shown once, with where to use it and the invitation's outcome", async () => {
    const markup = await html(<TenantSecretDialog created={created} onDone={() => {}} />);

    expect(markup).toContain("Acme Reports created");
    expect(markup).toContain("Copy the client secret now");
    expect(markup).toContain(created.tokenEndpoint);
    expect(markup).toContain(created.audience);
    expect(markup).toContain(created.clientId);
    expect(markup).toContain("Invitation sent");
    expect(markup).toContain("ada@acme.example was mailed an invitation");
    expect(markup).toContain("I have stored it somewhere safe");
  });

  it("says a failed invitation, and says nothing of one never asked for", async () => {
    const failed = await html(<TenantSecretDialog created={{ ...created, invitation: "failed" }} onDone={() => {}} />);
    expect(failed).toContain("The invitation could not be sent");

    const none = await html(
      <TenantSecretDialog created={{ ...created, administrator: null, invitation: null }} onDone={() => {}} />,
    );
    expect(none).not.toContain("nvitation");
  });
});

describe("a tenant's page", () => {
  const params = Promise.resolve({ tenantId: ID });

  it("names it, its slug, issuer and hosts, with its name to change and More to delete it", async () => {
    const markup = await html(TenantPage({ params }));

    expect(markup).toContain('<span class="cl-head-kind">Tenant</span>');
    expect(markup).toContain('<h1 class="cl-head-title">Acme Reports</h1>');
    expect(markup).toContain("acme-reports");
    expect(markup).toContain("https://auth.acme-reports.clavia.test");
    expect(markup).toContain("management.acme-reports.clavia.test");
    expect(markup).toContain("https://management.acme-reports.clavia.test/api/v1/");
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain('name="name"');
    expect(markup).toContain("Rename tenant");
    expect(markup).toContain(`/audit?target_type=tenant&amp;target_id=${ID}`);
  });

  it("offers no deletion for the system tenant, which Clavia never deletes", async () => {
    signedIn.api = { tenants: { get: async () => SYSTEM } };
    const markup = await html(TenantPage({ params }));

    expect(markup).toContain('<span class="cl-badge cl-badge-outline">System</span>');
    expect(markup).toContain("is never deleted");
    expect(markup).not.toContain('aria-haspopup="menu"');
  });

  it("is read only without update:tenants, and offers no deletion without delete:tenants", async () => {
    signedIn.scopes = ["read:tenants"];
    const markup = await html(TenantPage({ params }));

    expect(markup).toContain('<code class="cl-word">update:tenants</code>');
    expect(markup).not.toContain("Rename tenant");
    expect(markup).not.toContain('aria-haspopup="menu"');
    expect(markup).not.toContain("Open in the audit log");
  });
});

describe("a tenant's keys at the provider", () => {
  const ARN = "arn:aws:kms:eu-west-1:111122223333:key/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f";
  const NONE = { signing: null, encryption: null, saml_signing: null, saml_encryption: null };
  const card = () => html(TenantKeysCard({ tenantId: ID, name: "Acme Reports" }));

  beforeEach(() => {
    lists.signing = "elsewhere";
    lists.saml = "listed";
  });

  it("says where each kind is kept, and the references of those at the provider", async () => {
    signedIn.api = {
      tenants: { keys: async () => ({ ...NONE, signing: { active: ARN, next: "key/next", retired: ["key/old"] } }) },
    };
    const markup = await card();

    expect(markup).toContain("Keys at the provider");
    expect(markup.match(/At the provider</g)).toHaveLength(1);
    expect(markup.match(/In Clavia's database</g)).toHaveLength(2);
    expect(markup).toContain(ARN);
    expect(markup).toContain("A next key · 1 retired");
    expect(markup).toContain("Change…");
  });

  it("offers a kind the provider can keep, and says which this instance keeps in its database", async () => {
    signedIn.api = { tenants: { keys: async () => NONE } };
    const markup = await card();

    // Signing and encryption are on the signing backend, a provider here; the SAML keys' backend is the database.
    expect(markup.match(/Name at the provider…/g)).toHaveLength(2);
    expect(markup).toContain("This instance keeps no SAML keys at a provider");
  });

  it("offers every kind when it cannot tell, and leaves Clavia to answer", async () => {
    signedIn.scopes = ["read:tenants", "update:tenants"];
    signedIn.api = { tenants: { keys: async () => NONE } };

    expect((await card()).match(/Name at the provider…/g)).toHaveLength(3);
  });

  it("is read only without update:tenants", async () => {
    signedIn.scopes = ["read:tenants", "read:signing_keys"];
    signedIn.api = { tenants: { keys: async () => NONE } };
    const markup = await card();

    expect(markup).not.toContain("Name at the provider…");
    expect(markup).not.toContain("Change…");
  });

  it("is not on the system tenant's page, whose keys are the settings'", async () => {
    signedIn.api = { tenants: { get: async () => SYSTEM, keys: async () => NONE } };

    expect(await settledMarkup(TenantPage({ params: Promise.resolve({ tenantId: SYSTEM.id }) }))).not.toContain(
      "Keys at the provider",
    );
  });
});
