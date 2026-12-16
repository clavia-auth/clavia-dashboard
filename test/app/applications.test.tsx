import type { CurrentSession } from "@clavia-auth/core";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Verbatim } from "@/components/clavia";
import { ManagementError } from "@/core/management/errors";
import type { ClientsApi } from "@/core/management/management-api";
import type { Client, Page } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

import { client } from "../support/clients";

// The pages render as Next renders them on the server, with the operator, the Management API and the address replaced
// by doubles, and Next's navigation recorded instead of thrown.
const navigation = vi.hoisted(() => ({ redirected: [] as string[], refreshed: 0, pathname: "/applications" }));
const context = vi.hoisted(() => ({ scopes: [] as string[], clients: {} as Partial<ClientsApi> }));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    navigation.redirected.push(path);
  },
  unstable_rethrow: () => {},
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: () => {}, push: () => {} }),
}));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/config", () => ({ config: () => ({ clientId: "clavia-dashboard" }) }));
// The tenant the request is for: the system tenant, as these settings describe it.
vi.mock("@/server/site", () => ({ site: () => Promise.resolve({ clientId: "clavia-dashboard" }) }));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: context.scopes,
      data: null,
    } satisfies CurrentSession),
    api: { clients: context.clients },
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { ApplicationsList } = await import("@/app/(console)/applications/applications-list");
const { factsOf, FACTS, FACT_MEANINGS } = await import("@/app/(console)/applications/facts");
const { grantUnavailable, kindOf } = await import("@/app/(console)/applications/kinds");
const { registrationFrom } = await import("@/app/(console)/applications/registration");
const { createApplication, rotateSecret, saveApplicationSettings } =
  await import("@/app/(console)/applications/actions");
const { ClientSecretDialog } = await import("@/app/(console)/applications/client-secret-dialog");

const IDLE = { status: "idle" } as const;
const html = (element: React.ReactElement) =>
  renderToStaticMarkup(element).replaceAll("&#x27;", "'").replaceAll("&quot;", '"');
const page = (items: Client[], total = items.length): Page<Client> => ({ items, total, page: 1, per_page: 25 });

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);

  return data;
}

beforeEach(() => {
  navigation.redirected = [];
  navigation.refreshed = 0;
  navigation.pathname = "/applications";
  context.scopes = ["read:clients", "create:clients", "update:clients", "delete:clients", "read:audit_events"];
  context.clients = { get: async () => client() };
});

/** A value as Verbatim prints it: hyphens kept with the character after them. */
const verbatim = (value: string) => renderToStaticMarkup(<Verbatim value={value} />);

describe("an application's facts", () => {
  it("say whether it keeps a secret and whether it is yours", () => {
    expect(factsOf(client())).toEqual(["Confidential", "First-party"]);
    expect(factsOf(client({ client_type: "public", is_first_party: false }))).toEqual(["Public", "Third-party"]);
  });

  it("say Unvetted, one word, only for an application that registered itself with no access token", () => {
    const registered = (access: "open" | "protected") => ({
      access,
      initial_access_token_id: null,
      registered_at: "2026-03-14T09:00:00Z",
    });

    expect(factsOf(client({ is_first_party: false, registration: registered("open") }))).toEqual([
      "Confidential",
      "Third-party",
      "Unvetted",
    ]);
    expect(factsOf(client({ is_first_party: false, registration: registered("protected") }))).toEqual([
      "Confidential",
      "Third-party",
    ]);
  });

  it("each have one line saying what they mean", () => {
    expect(FACTS).toEqual(["Confidential", "Public", "First-party", "Third-party", "Unvetted"]);
    expect(FACT_MEANINGS["Third-party"]).toContain("Fixed once created");
  });
});

describe("an application's kind", () => {
  it("is read from what it does", () => {
    expect(kindOf(client())).toBe("web");
    expect(kindOf(client({ client_type: "public" }))).toBe("spa");
    expect(kindOf(client({ grant_types: ["client_credentials"] }))).toBe("machine");
    expect(kindOf(client({ grant_types: ["urn:ietf:params:oauth:grant-type:device_code", "refresh_token"] }))).toBe(
      "device",
    );
    expect(kindOf(client({ grant_types: [] }))).toBeNull();
  });

  it("explains the grants it cannot hold", () => {
    expect(grantUnavailable("client_credentials", client({ client_type: "public" }))).toContain("confidential");
    expect(
      grantUnavailable("urn:ietf:params:oauth:grant-type:device_code", client({ is_first_party: false })),
    ).toContain("first-party");
    expect(grantUnavailable("client_credentials", client())).toBeNull();
  });
});

describe("the origin filter", () => {
  it("reads the two ways Clavia filters by, and lists every application otherwise", () => {
    expect(registrationFrom("open")).toBe("open");
    expect(registrationFrom("protected")).toBe("protected");
    expect(registrationFrom(undefined)).toBeUndefined();
    expect(registrationFrom("OPEN")).toBeUndefined();
    expect(registrationFrom("first-party")).toBeUndefined();
  });
});

describe("the applications list", () => {
  it("has a header for every column, the kind and the facts of each application", () => {
    const markup = html(
      <ApplicationsList clients={page([client()])} search={undefined} registration={undefined} canCreate />,
    );

    for (const column of ["Application", "Kind", "Facts", "Created"]) {
      expect(markup).toContain(`<th scope="col">${column}</th>`);
    }
    expect(markup).toContain(
      '<a href="/applications/acme-reports">Acme Reports<span class="cl-sub cl-mono">acme-reports</span></a>',
    );
    expect(markup).toContain("Regular web application");
    expect(markup).toContain('<span class="cl-badge">Confidential</span>');
    expect(markup).toContain('<span class="cl-badge">First-party</span>');
  });

  it("marks an unvetted application with the attention chip", () => {
    const markup = html(
      <ApplicationsList
        clients={page([
          client({
            client_id: "tpc_Xr41nB0e",
            is_first_party: false,
            registration: { access: "open", initial_access_token_id: null, registered_at: "2026-03-14T09:00:00Z" },
          }),
        ])}
        search={undefined}
        registration="open"
        canCreate
      />,
    );

    expect(markup).toMatch(/cl-chip-attention">.*Unvetted<\/span>/);
  });

  it("says when nothing matches the search, with the way back", () => {
    const markup = html(<ApplicationsList clients={page([])} search="billing" registration="open" canCreate />);

    expect(markup).toContain("No match");
    expect(markup).toContain("No application's name or client ID contains “billing”.");
    expect(markup).toContain('href="/applications?registration=open"');
  });

  it("says when no application is of the origin chosen", () => {
    const markup = html(<ApplicationsList clients={page([])} search={undefined} registration="open" canCreate />);

    expect(markup).toContain("None of that origin");
    expect(markup).toContain("none is unvetted");
  });

  it("names the scope creating needs to an operator without it", () => {
    const markup = html(
      <ApplicationsList clients={page([])} search={undefined} registration={undefined} canCreate={false} />,
    );

    expect(markup).toContain("create:clients");
  });
});

describe("the applications page", () => {
  it("offers Create application, the origin filter, and what the facts mean", async () => {
    context.clients = { list: async () => page([client()]) };
    const { default: Page } = await import("@/app/(console)/applications/page");
    const markup = html(await Page({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain('<h1 class="cl-head-title">Applications</h1>');
    expect(markup).toContain('href="/applications/new"');
    expect(markup).toContain('aria-label="Origin"');
    expect(markup).not.toContain('aria-label="Kind"');
    expect(markup).toContain("What the facts mean");
    expect(markup).toContain(FACT_MEANINGS.Unvetted);
  });

  it("offers no Create application without create:clients", async () => {
    context.scopes = ["read:clients"];
    const { default: Page } = await import("@/app/(console)/applications/page");
    const markup = html(await Page({ searchParams: Promise.resolve({}) }));

    expect(markup).not.toContain("Create application");
  });
});

describe("an application's header", () => {
  const params = Promise.resolve({ clientId: "acme-reports" });

  it("says what it is, its facts, PKCE and DPoP when required, Try a sign-in and More", async () => {
    navigation.pathname = "/applications/acme-reports";
    context.clients = { get: async () => client({ dpop_bound_access_tokens: true }) };
    const { default: Layout } = await import("@/app/(console)/applications/[clientId]/layout");
    const markup = html(await Layout({ params, children: null }));

    expect(markup).toContain('<span class="cl-head-kind">Application · Regular web application</span>');
    expect(markup).toContain('<h1 class="cl-head-title">Acme Reports</h1>');
    expect(markup).toContain(`<span class="cl-id-value">${verbatim("acme-reports")}</span>`);
    expect(markup).toMatch(/cl-chip-in-place">.*PKCE required<\/span>/);
    expect(markup).toMatch(/cl-chip-in-place">.*DPoP required<\/span>/);
    expect(markup).toContain('href="/tools/try-sign-in?client=acme-reports"');
    expect(markup).toContain('aria-haspopup="menu"');
    // The tabs stay as they were, the sign-in methods named as everywhere else, at the same address.
    expect(markup).toContain(">Settings</a>");
    expect(markup).toMatch(/href="\/applications\/acme-reports\/connections"[^>]*>Sign-in methods<\/a>/);
    expect(markup).not.toContain(">Connections</a>");
    expect(markup).toContain(">Activity</a>");
  });

  it("offers no Try a sign-in to an application that signs nobody in, and no DPoP chip when not required", async () => {
    context.clients = {
      get: async () => client({ grant_types: ["client_credentials"], redirect_uris: [], response_types: [] }),
    };
    const { default: Layout } = await import("@/app/(console)/applications/[clientId]/layout");
    const markup = html(await Layout({ params, children: null }));

    expect(markup).toContain("Application · Machine to machine");
    expect(markup).not.toContain("Try a sign-in");
    expect(markup).not.toContain("PKCE required");
    expect(markup).not.toContain("DPoP required");
  });
});

describe("the Settings tab", () => {
  const params = Promise.resolve({ clientId: "acme-reports" });

  it("has Basics, Grants, Security and Sign-out, and no change bar until something changes", async () => {
    const { default: Settings } = await import("@/app/(console)/applications/[clientId]/page");
    const markup = html(await Settings({ params }));

    for (const card of ["Basics", "Grants", "Security", "Sign-out"]) {
      expect(markup).toContain(`<h2 class="cl-card-title">${card}</h2>`);
    }
    expect(markup).toContain("Require PAR (Pushed Authorization Requests)");
    expect(markup).toContain("Require DPoP");
    expect(markup).toContain("Require PKCE");
    expect(markup).toContain("Sign-in strength");
    expect(markup).not.toContain("cl-bar");
    expect(markup).not.toContain("Read only");
  });

  it("explains the grants a public application cannot hold", async () => {
    context.clients = { get: async () => client({ client_type: "public", token_endpoint_auth_method: "none" }) };
    const { default: Settings } = await import("@/app/(console)/applications/[clientId]/page");
    const markup = html(await Settings({ params }));

    expect(markup).toContain("Only a confidential application can act as itself");
    expect(markup).not.toContain("Client authentication");
  });

  it("is read only without update:clients, naming the scope, with no change bar", async () => {
    context.scopes = ["read:clients"];
    const { default: Settings } = await import("@/app/(console)/applications/[clientId]/page");
    const markup = html(await Settings({ params }));

    expect(markup).toContain("Read only");
    expect(markup).toContain('<code class="cl-word">update:clients</code>');
    expect(markup).toMatch(/<fieldset disabled=""/);
  });

  it("says an unvetted application is unvetted", async () => {
    context.clients = {
      get: async () =>
        client({
          is_first_party: false,
          registration: { access: "open", initial_access_token_id: null, registered_at: "2026-03-14T09:00:00Z" },
        }),
    };
    const { default: Settings } = await import("@/app/(console)/applications/[clientId]/page");
    const markup = html(await Settings({ params }));

    expect(markup).toContain('<span class="cl-notice-title">Unvetted</span>');
    expect(markup).not.toContain("Registered itself");
  });
});

describe("creating an application", () => {
  it("is a page: the kind first, then the details, first-party said to be fixed", async () => {
    navigation.pathname = "/applications/new";
    const { default: Create } = await import("@/app/(console)/applications/new/page");
    const markup = html(await Create());

    expect(markup.indexOf("Regular web application")).toBeLessThan(markup.indexOf("Details"));
    expect(markup).toContain("Machine to machine");
    expect(markup).toContain("Fixed once created");
    expect(markup).not.toContain("every setting can be changed afterwards");
    expect(markup).toContain(">Create application</button>");
    expect(markup).toContain(">Cancel</a>");
  });

  it("hands a confidential application's secret back once, for the page to show", async () => {
    const create = vi.fn<ClientsApi["create"]>(
      async () =>
        ({ ...client({ client_id: "k3Jq9" }), client_secret: "cs_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG" }) as Awaited<
          ReturnType<ClientsApi["create"]>
        >,
    );
    context.clients = { create };

    const state = await createApplication(
      IDLE,
      form({
        name: "Acme Reports",
        kind: "web",
        redirect_uris: "https://reports.acme.example/callback\n",
        is_first_party: "on",
      }),
    );

    expect(create).toHaveBeenCalledWith({
      name: "Acme Reports",
      client_type: "confidential",
      token_endpoint_auth_method: "client_secret_basic",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      redirect_uris: ["https://reports.acme.example/callback"],
      is_first_party: true,
    });
    expect(state.credentials).toEqual({
      clientId: "k3Jq9",
      name: "Acme Reports",
      secret: "cs_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG",
    });
    expect(navigation.redirected).toEqual([]);
  });

  it("opens a public application at once: it has no secret to show", async () => {
    context.clients = {
      create: async () =>
        ({ ...client({ client_id: "m0b1le", client_type: "public" }), client_secret: null }) as Awaited<
          ReturnType<ClientsApi["create"]>
        >,
    };

    await createApplication(IDLE, form({ name: "Acme Mobile", kind: "spa", redirect_uris: "com.acme:/cb" }));

    expect(navigation.redirected).toEqual(["/applications/m0b1le"]);
  });

  it("refuses a name longer than Clavia takes, before Clavia is asked", async () => {
    const create = vi.fn<ClientsApi["create"]>();
    context.clients = { create };

    const state = await createApplication(IDLE, form({ name: "é".repeat(61), kind: "machine" }));

    expect(state).toMatchObject({ status: "error", fields: { name: "At most 120 bytes." } });
    expect(create).not.toHaveBeenCalled();
  });
});

describe("the shown-once client secret", () => {
  it("is masked until asked, beside the client ID, and closes only once stored", () => {
    const markup = html(
      <ClientSecretDialog
        open
        title="Acme Reports is created"
        intro="This is the only time the secret is shown."
        clientId="k3Jq9"
        secret="cs_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG"
        onDone={() => {}}
      />,
    );

    expect(markup).toContain("Store the client secret now");
    expect(markup).toContain('<span class="cl-id-value">k3Jq9</span>');
    expect(markup).not.toContain("cs_7hJ2kQ9vX4nB8mR1tY6pL3wZ0aE5sD2fG");
    expect(markup).toContain("cs_7hJ");
    expect(markup).toContain("I have stored it somewhere safe");
    expect(markup).toMatch(/<button type="button" class="cl-btn cl-btn-primary" disabled="">Done<\/button>/);
  });

  it("comes back from a rotation", async () => {
    context.clients = {
      rotateSecret: async () =>
        ({ ...client(), client_secret: "cs_new_secret_value_long_enough" }) as Awaited<
          ReturnType<ClientsApi["rotateSecret"]>
        >,
    };

    const state = await rotateSecret("acme-reports");

    expect(state).toMatchObject({ status: "success", credentials: { secret: "cs_new_secret_value_long_enough" } });
  });
});

describe("saving the settings", () => {
  it("sends only what changed, the code response type with the code grant", async () => {
    const update = vi.fn<ClientsApi["update"]>(async () => client());
    context.clients = { update };

    const state = await saveApplicationSettings("acme-reports", {
      grant_types: ["authorization_code"],
      dpop_bound_access_tokens: true,
    });

    expect(state).toMatchObject({ status: "success", message: "Settings saved." });
    expect(update).toHaveBeenCalledWith("acme-reports", {
      grant_types: ["authorization_code"],
      dpop_bound_access_tokens: true,
      response_types: ["code"],
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("never requires DPoP of the dashboard's own application, which sends no proofs", async () => {
    const update = vi.fn<ClientsApi["update"]>();
    context.clients = { update };

    const state = await saveApplicationSettings("clavia-dashboard", { dpop_bound_access_tokens: true });

    expect(state).toMatchObject({ status: "error", fields: { dpop_bound_access_tokens: expect.any(String) } });
    expect(update).not.toHaveBeenCalled();
  });

  it("refuses anything the tab does not change", async () => {
    const update = vi.fn<ClientsApi["update"]>();
    context.clients = { update };

    const state = await saveApplicationSettings("acme-reports", { jwks: null });

    expect(state.status).toBe("error");
    expect(update).not.toHaveBeenCalled();
  });
  it("reloads the page when the application changed meanwhile, and says the changes are kept to save again", async () => {
    const update = vi.fn<ClientsApi["update"]>(async () => {
      throw new ManagementError(
        "changed",
        "The client changed while this change was made: read it again and send it again.",
      );
    });
    context.clients = { update };

    const state = await saveApplicationSettings("acme-reports", { name: "Acme Reports 2" });

    expect(navigation.refreshed).toBe(1);
    expect(state).toEqual({
      status: "error",
      message:
        "This application was changed while you were editing it, by another operator or by the application itself, so your changes were not saved. What is shown now is the application as it is, with your changes kept: review them and save again.",
      fields: {},
      at: expect.any(Number),
      reloaded: true,
    });
  });
});
