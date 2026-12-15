import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { byWhom } from "@/app/(console)/connections/[name]/activity/by-whom";
import { maskSecret, Verbatim } from "@/components/clavia";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Connection, ManagementScope, ProvisioningToken } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
// Today, for every expiry the pages count.
const NOW = vi.hoisted(() => Date.parse("2026-12-14T12:00:00Z"));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope), identity: { subject: "operator" } },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/pages", () => ({
  everyPage: async <T,>(read: (page: number, perPage: number) => Promise<{ items: T[] }>) => ({
    items: (await read(1, 100)).items,
    complete: true,
  }),
}));
vi.mock("@/server/config", () => ({
  config: () => ({ managementApi: new URL("https://management.clavia.test/api/v1") }),
}));
vi.mock("@/app/(console)/connections/[name]/data", async (original) => ({
  ...(await original<typeof import("@/app/(console)/connections/[name]/data")>()),
  renderedAt: () => NOW,
}));
vi.mock("@/app/(console)/connections/actions", () => {
  const action = async () => IDLE;
  return {
    createConnection: action,
    updateConnection: action,
    refreshSamlMetadata: action,
    issueProvisioningToken: action,
    revokeProvisioningToken: action,
    setConnectionEnabled: action,
    deleteConnection: action,
  };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not found");
  },
  usePathname: () => "/connections/okta-acme",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { ConnectionsList } = await import("@/app/(console)/connections/connections-list");
const { default: ConnectionLayout } = await import("@/app/(console)/connections/[name]/layout");
const { default: SettingsPage } = await import("@/app/(console)/connections/[name]/page");
const { default: IdentityProviderPage } = await import("@/app/(console)/connections/[name]/identity-provider/page");
const { default: ProvisioningPage } = await import("@/app/(console)/connections/[name]/provisioning/page");
const { IssuedTokenDialog } = await import("@/app/(console)/connections/[name]/provisioning/issue-token-dialog");
const { CreateMethodForm } = await import("@/app/(console)/connections/new/create-method-form");

const day = 24 * 3600 * 1000;
const at = (days: number) => new Date(NOW + days * day).toISOString();

function connection(changes: Partial<Connection> = {}): Connection {
  return {
    name: "okta-acme",
    display_name: "Okta — Acme staff",
    strategy: "saml",
    is_enabled: true,
    is_domain_connection: false,
    allow_sign_up: false,
    require_verified_email: false,
    require_provisioning: true,
    offer_passkeys: false,
    configured: true,
    usable: true,
    oidc_issuer: null,
    oidc_client_id: null,
    oidc_scope: null,
    saml: {
      entity_id: "http://www.okta.com/exk9a2bc3dE4fG5h6",
      sso_url: "https://acme.okta.com/app/acme/exk9a2bc3dE4fG5h6/sso/saml",
      metadata_url: "https://acme.okta.com/app/exk9a2bc3dE4fG5h6/sso/saml/metadata",
      certificates: [
        { sha256: "4e2a910c".repeat(8), not_after: at(24) },
        { sha256: "a1773ec4".repeat(8), not_after: "2028-03-14T00:00:00Z" },
      ],
      subject_attribute: null,
      name_id_format: "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent",
      email_attribute: "user.email",
      email_trusted: true,
      name_attribute: "user.displayName",
      given_name_attribute: null,
      family_name_attribute: null,
      sign_requests: true,
      require_encryption: true,
      require_gcm: true,
      service_provider: {
        entity_id: "https://auth.clavia.test/auth/saml/okta-acme",
        acs_url: "https://auth.clavia.test/auth/saml/okta-acme/acs",
        metadata_url: "https://auth.clavia.test/auth/saml/okta-acme/metadata",
        warning: null,
      },
    },
    created_at: "2026-01-15T10:00:00Z",
    ...changes,
  };
}

function token(changes: Partial<ProvisioningToken> = {}): ProvisioningToken {
  return {
    id: "5b3a2f10-7d8e-4c11-a2b3-c4d5e6f7a8b9",
    connection: "okta-acme",
    description: "Okta production",
    created_at: "2026-01-15T10:00:00Z",
    expires_at: at(200),
    expiring_soon: false,
    state: "active",
    revoked_at: null,
    subject_attribute: "externalId",
    addresses_trusted: false,
    delete_deactivates: false,
    ...changes,
  };
}

const params = Promise.resolve({ name: "okta-acme" });
// The console's providers give the tooltips of RelativeTime their context.
const render = (element: React.ReactElement) =>
  renderToStaticMarkup(<TooltipProvider>{element}</TooltipProvider>)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

function serve(method: Connection, tokens: ProvisioningToken[] = []) {
  signedIn.api = {
    connections: { get: async () => method },
    clients: {
      list: async () => ({
        items: [
          { client_id: "reports", name: "Acme Reports", connections: ["okta-acme"] },
          { client_id: "billing", name: "Billing", connections: ["password"] },
        ],
        total: 2,
        page: 1,
        per_page: 100,
      }),
    },
    provisioningTokens: { list: async () => ({ items: tokens, total: tokens.length, page: 1, per_page: 100 }) },
  };
}

beforeEach(() => {
  signedIn.scopes = [
    "read:connections",
    "update:connections",
    "delete:connections",
    "read:clients",
    "read:provisioning_tokens",
    "create:provisioning_tokens",
    "delete:provisioning_tokens",
    "read:audit_events",
  ];
  serve(connection());
});

/** A value as Verbatim prints it: hyphens kept with the character after them. */
const verbatim = (value: string) => renderToStaticMarkup(<Verbatim value={value} />);

describe("the sign-in methods list", () => {
  const rows = [
    { connection: connection(), applications: 3 },
    {
      connection: connection({ name: "github", display_name: "GitHub", strategy: "social", usable: false }),
      applications: 0,
    },
    {
      connection: connection({ name: "partner", display_name: "Partner SSO", strategy: "oidc", is_enabled: false }),
      applications: 0,
    },
  ];

  it("says each state in its one word", () => {
    const html = render(<ConnectionsList rows={rows} total={3} filtered={false} />);

    expect(html).toMatch(/cl-chip-in-place">.*?On<\/span>/);
    expect(html).toMatch(/cl-chip-attention">.*?Needs setup<\/span>/);
    expect(html).toMatch(/cl-chip-recommended">.*?Off<\/span>/);
    expect(html).not.toContain("Not configured");
    expect(html).not.toContain("cannot work yet");
  });

  it("opens a method by its name, and switches nothing in place", () => {
    const html = render(<ConnectionsList rows={rows} total={3} filtered={false} />);

    expect(html).toContain(
      '<a href="/connections/okta-acme">Okta — Acme staff<span class="cl-sub cl-mono">okta-acme</span></a>',
    );
    expect(html).not.toContain('role="switch"');
  });

  it("says how many applications offer each, or that it is not known", () => {
    expect(render(<ConnectionsList rows={rows} total={3} filtered={false} />)).toContain("3 applications");
    expect(render(<ConnectionsList rows={rows} total={3} filtered={false} />)).toContain("No application offers it");
    expect(
      render(<ConnectionsList rows={[{ connection: connection(), applications: null }]} total={1} filtered={false} />),
    ).toContain("needs read:clients");
  });

  it("says when a search finds nothing, with the way back", () => {
    const html = render(<ConnectionsList rows={[]} total={3} filtered />);

    expect(html).toContain("No match");
    expect(html).toContain('href="/connections"');
  });
});

describe("a sign-in method's page", () => {
  it("names its kind, its name, its state and its tabs, Activity last", async () => {
    const html = render(await ConnectionLayout({ params, children: null }));

    expect(html).toContain("Sign-in method · SAML");
    expect(html).toContain('<h1 class="cl-head-title">Okta — Acme staff</h1>');
    expect(html).toContain(`<span class="cl-id-value">${verbatim("okta-acme")}</span>`);
    expect(html).toMatch(/cl-chip-in-place">.*?On<\/span>/);
    const tabs = [...html.matchAll(/class="cl-tab"[^>]*>([^<]+)/g)].map((match) => match[1]);
    expect(tabs).toEqual(["Settings", "Identity provider", "Provisioning", "Activity"]);
  });

  it("calls a method switched on that cannot work Needs setup, and marks a built-in one", async () => {
    serve(connection({ name: "github", display_name: "GitHub", strategy: "social", usable: false, saml: null }));
    const html = render(await ConnectionLayout({ params, children: null }));

    expect(html).toMatch(/cl-chip-attention">.*?Needs setup<\/span>/);
    expect(html).toContain("Built in");
    const tabs = [...html.matchAll(/class="cl-tab"[^>]*>([^<]+)/g)].map((match) => match[1]);
    expect(tabs).toEqual(["Settings", "Activity"]);
  });

  it("has no switch to turn it off among its settings", async () => {
    const html = render(await SettingsPage({ params }));

    expect(html).toContain("Save settings");
    expect(html).toContain("Only people a directory provisioned");
    expect(html).not.toContain('name="is_enabled"');
    expect(html).toContain("Acme Reports");
    expect(html).not.toContain("Billing");
  });

  it("says why its settings cannot be changed, by the scope", async () => {
    signedIn.scopes = ["read:connections"];
    const html = render(await SettingsPage({ params }));

    expect(html).toContain("Read only");
    expect(html).toContain("update:connections");
    expect(html).not.toContain("Save settings");
  });
});

describe("a SAML method's identity provider", () => {
  it("gives what the provider needs, and flags a certificate that expires within thirty days", async () => {
    const html = render(await IdentityProviderPage({ params }));

    expect(html).toContain("Give these to Okta — Acme staff");
    expect(html).toContain(verbatim("https://auth.clavia.test/auth/saml/okta-acme/acs"));
    expect(html).toMatch(/cl-chip-attention">.*?In 24 days<\/span>/);
    expect(html).toContain("14 March 2028");
    expect(html).toContain("Must be encrypted, with AES-GCM");
  });

  it("says a document cannot be refreshed", async () => {
    const saml = connection().saml!;
    serve(connection({ saml: { ...saml, metadata_url: null } }));
    const html = render(await IdentityProviderPage({ params }));

    expect(html).toContain("Given as a document");
    expect(html).not.toContain("Refresh metadata");
  });
});

describe("a method's provisioning", () => {
  it("warns of an active token that expires within thirty days, with the way to replace it", async () => {
    serve(connection(), [
      token({ expiring_soon: true, expires_at: at(9) }),
      token({ id: "old", description: "Okta staging", state: "revoked" }),
    ]);
    const html = render(await ProvisioningPage({ params }));

    expect(html).toContain("The token “Okta production” expires in 9 days");
    expect(html).toContain("Issue a new token…");
    expect(html).toMatch(/cl-chip-attention">.*?Expires soon<\/span>/);
    expect(html).toMatch(/cl-chip-recommended">.*?Revoked<\/span>/);
    expect(html).toContain("https://management.clavia.test/scim/v2");
  });

  it("warns of nothing while every token has time left", async () => {
    serve(connection(), [token()]);
    const html = render(await ProvisioningPage({ params }));

    expect(html).not.toContain("Issue a new token…");
    expect(html).toMatch(/cl-chip-in-place">.*?Active<\/span>/);
    expect(html).toContain('aria-label="Revoke Okta production"');
  });

  it("says which scope listing the tokens needs", async () => {
    signedIn.scopes = ["read:connections"];
    const html = render(await ProvisioningPage({ params }));

    expect(html).toContain("read:provisioning_tokens");
    expect(html).not.toContain("Issue token…");
  });
});

describe("a provisioning token just issued", () => {
  const issued = {
    token: "not-a-real-token-not-a-real-token-not-a-rea",
    baseUrl: "https://management.clavia.test/scim/v2",
    description: "Okta production 2027",
    expiresAt: "2027-12-13T12:00:00Z",
  };

  it("is shown once, masked, with the base URL and its expiry beside it", () => {
    const html = render(<IssuedTokenDialog issued={issued} onDone={() => {}} />);

    expect(html).toContain("Token issued for Okta production 2027");
    expect(html).toContain("Store the token and the base URL now");
    expect(html).toContain("https://management.clavia.test/scim/v2");
    expect(html).toContain("13 December 2027");
    // Masked until the operator asks to see it.
    expect(html).not.toContain(issued.token);
    expect(html).toContain(verbatim(maskSecret(issued.token)));
  });

  it("closes only once the operator says it is stored", () => {
    const html = render(<IssuedTokenDialog issued={issued} onDone={() => {}} />);

    expect(html).toContain("I have stored it somewhere safe");
    expect(html).toMatch(/<button type="button" class="cl-btn cl-btn-primary" disabled="">Done<\/button>/);
  });
});

describe("adding a sign-in method", () => {
  it("asks for the kind first, of the three an operator adds", () => {
    const html = render(<CreateMethodForm />);

    for (const kind of ["Password pool", "OpenID Connect", "SAML"]) expect(html).toContain(kind);
    expect(html).toMatch(/<input type="radio"[^>]*name="strategy" checked="" value="database"/);
    expect(html).toContain("Add sign-in method");
    // Social providers and email codes are built in: switched on, never added.
    expect(html).not.toContain('value="social"');
    expect(html).not.toContain('value="passwordless"');
  });

  it("takes a SAML metadata document from a file through the design system's picker, not the browser's own", () => {
    const html = render(<CreateMethodForm initialKind="saml" />);

    expect(html).toMatch(
      /<input[^>]*type="file"[^>]*class="cl-file-input"[^>]*accept=".xml,application\/xml,text\/xml"/,
    );
    expect(html).toContain(">Upload the document…</label>");
    expect(html).toContain("No file chosen");
    expect(html).toContain("an XML file of at most 1 MiB");
  });
});

describe("who changed a sign-in method", () => {
  const names = { users: { ada: "ada@acme.example" }, clients: { "acme-reports": "Acme Reports" } };
  const actor = { kind: "person", user_id: null, client_id: null, provisioning_token_id: null } as const;

  it("names a person by their address, an application by its name", () => {
    expect(byWhom({ actor: { ...actor, user_id: "ada" } }, names)).toBe("ada@acme.example");
    expect(byWhom({ actor: { ...actor, kind: "application", client_id: "acme-reports" } }, names)).toBe("Acme Reports");
  });

  it("names the system actor Clavia: a shell command or the server on its own, nobody in the dashboard", () => {
    expect(byWhom({ actor: { ...actor, kind: "system" } }, names)).toBe("Clavia");
  });
});
