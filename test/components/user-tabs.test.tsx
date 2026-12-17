import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  byWhom,
  eventMark,
  whatHappened,
  type ActivityNames,
} from "@/app/(console)/users/[userId]/activity/what-happened";
import { secondFactor } from "@/app/(console)/users/[userId]/passkeys/second-factor";
import { shortSid, signInMethods, signInPhrase } from "@/app/(console)/users/[userId]/sessions/methods";
import { callName, day } from "@/app/(console)/users/[userId]/words";
import { ConsequenceButton } from "@/components/app/consequence-button";
import type { AuditEvent, ManagementScope, User, UserPasskey, UserSession } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope), identity: { subject: "operator" } },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/users",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(console)/users/actions", () => {
  const action = async () => IDLE;
  return {
    endSession: action,
    endAllSessions: action,
    withdrawConsent: action,
    removePasskey: action,
    resetMfa: action,
    unlinkIdentity: action,
    replaceRoles: action,
  };
});

const USER: User = {
  id: "8d0f5a52-4a1c-4c4e-9d55-0d1b6a8f0c11",
  connection: "acme-workforce",
  email: "grace@acme.example",
  email_verified: true,
  is_active: true,
  has_password: true,
  password_changed_at: null,
  mfa_enrolled: true,
  passkey_count: 1,
  name: "Grace Hopper",
  given_name: "Grace",
  family_name: "Hopper",
  nickname: null,
  picture: null,
  locale: null,
  created_at: "2026-03-14T09:00:00Z",
  updated_at: "2026-03-14T09:00:00Z",
  app_metadata: {},
};

const SESSION: UserSession = {
  sid: "9f2c55e0b7d34a1e8c6f2b9d0e4a71e0",
  created_at: "2026-12-14T09:12:00Z",
  expires_at: "2026-12-14T21:12:00Z",
  amr: ["hwk", "user", "mfa"],
  connection: "acme-workforce",
  clients: [{ client_id: "acme-reports", name: "Acme Reports" }],
};

const PASSKEY: UserPasskey = {
  id: "5b3a2f10-7d8e-4c11-a2b3-c4d5e6f7a8b9",
  name: "MacBook Pro",
  synced: true,
  backed_up: true,
  aaguid: null,
  created_at: "2026-03-14T09:00:00Z",
  last_used_at: null,
};

const params = Promise.resolve({ userId: USER.id });
const html = async (page: Promise<React.ReactElement>) =>
  renderToStaticMarkup(await page)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

beforeEach(() => {
  signedIn.scopes = ["read:users", "update:users", "read:roles", "update:roles", "read:audit_events"];
  signedIn.api = {
    users: {
      get: async () => USER,
      sessions: async () => [SESSION],
      passkeys: async () => [PASSKEY],
      consents: async () => [],
      identities: async () => [],
    },
  };
});

describe("what a user's tabs call the person", () => {
  it("is their given name, else their name, else their address", () => {
    expect(callName({ given_name: "Grace", name: "Grace Hopper", email: "grace@acme.example" })).toBe("Grace");
    expect(callName({ given_name: " ", name: "Grace Hopper", email: "grace@acme.example" })).toBe("Grace Hopper");
    expect(callName({ given_name: null, name: null, email: "grace@acme.example" })).toBe("grace@acme.example");
  });

  it("write a day as the user's page does, in UTC", () => {
    expect(day("2026-03-14T23:30:00Z")).toBe("14 March 2026");
  });
});

describe("how a person signed in", () => {
  it("names each factor once, a passkey whatever its kind, two-factor last", () => {
    expect(signInMethods(["hwk", "user", "mfa"])).toEqual(["Passkey", "Two-factor"]);
    expect(signInMethods(["pwd", "otp", "mfa"])).toEqual(["Password", "One-time code", "Two-factor"]);
    expect(signInMethods(["swk", "hwk"])).toEqual(["Passkey"]);
    expect(signInMethods(["ext"])).toEqual(["External provider"]);
  });

  it("shows a method it does not know as Clavia wrote it", () => {
    expect(signInMethods(["sms"])).toEqual(["sms"]);
  });

  it("says the factors in a sentence, none for an external provider", () => {
    expect(signInPhrase(["pwd"])).toBe("a password");
    expect(signInPhrase(["pwd", "otp", "mfa"])).toBe("a password and a one-time code");
    expect(signInPhrase(["pwd", "otp", "swk", "mfa"])).toBe("a password, a one-time code and a passkey");
    expect(signInPhrase(["ext"])).toBeNull();
  });

  it("shortens a sid to its first and last four characters", () => {
    expect(shortSid("9f2c55e0b7d34a1e8c6f2b9d0e4a71e0")).toBe("9f2c…71e0");
    expect(shortSid("short")).toBe("short");
  });
});

describe("the authenticator app", () => {
  it("is not set up when two-factor is off, and nothing is to reset", () => {
    expect(secondFactor({ mfa_enrolled: false, passkey_count: 0 })).toEqual({
      app: "Not set up",
      note: null,
      resettable: false,
    });
  });

  it("is set up when two-factor is on without a passkey", () => {
    expect(secondFactor({ mfa_enrolled: true, passkey_count: 0 })).toMatchObject({ app: "Set up", resettable: true });
  });

  it("is not known beside a passkey, and says why", () => {
    const factor = secondFactor({ mfa_enrolled: true, passkey_count: 2 });
    expect(factor.app).toBe("Not known");
    expect(factor.note).toContain("does not say");
    expect(factor.resettable).toBe(true);
  });
});

describe("a user's activity", () => {
  const names: ActivityNames = {
    users: { "4a7c0e2b-0000-4000-8000-000000000001": "ben@acme.example" },
    clients: { "acme-reports": "Acme Reports" },
    roles: { rol_billing: "Billing admin" },
  };
  const event = (overrides: Partial<AuditEvent>): AuditEvent => ({
    id: "e1",
    type: "authentication.succeeded",
    occurred_at: "2026-12-14T09:12:00Z",
    outcome: "success",
    actor: { kind: "person", user_id: USER.id, client_id: null, provisioning_token_id: null },
    target: { type: "user", id: USER.id },
    details: {},
    client_address: null,
    user_agent: null,
    ...overrides,
  });

  it("marks a sign-in and a refusal as states, and a change as a fact", () => {
    expect(eventMark(event({}))).toEqual({ kind: "state", state: "in-place", label: "Signed in" });
    expect(eventMark(event({ type: "authentication.failed", outcome: "failure" }))).toEqual({
      kind: "state",
      state: "attention",
      label: "Refused",
    });
    expect(eventMark(event({ type: "user.roles_changed" }))).toEqual({ kind: "fact", label: "Roles changed" });
  });

  it("says how a person signed in, and to which application", () => {
    const signIn = event({
      details: { amr: ["hwk", "user", "mfa"], connection: "acme-workforce", sid: "s" },
      actor: { kind: "person", user_id: USER.id, client_id: "acme-reports", provisioning_token_id: null },
    });
    expect(whatHappened(signIn, names)).toBe("With a passkey, to Acme Reports");
    expect(whatHappened(event({ details: { amr: ["ext"], connection: "google" } }), names)).toBe("Through google");
  });

  it("says why a sign-in was refused, and shows a reason it does not know as it came", () => {
    expect(whatHappened(event({ type: "authentication.failed", details: { reason: "wrong_password" } }), names)).toBe(
      "Wrong password",
    );
    expect(whatHappened(event({ type: "authentication.failed", details: { reason: "new_reason" } }), names)).toBe(
      "new_reason",
    );
  });

  it("names the roles a change gave, and keeps an id it cannot name", () => {
    expect(whatHappened(event({ type: "user.roles_changed", details: { given: ["rol_billing"] } }), names)).toBe(
      "Given Billing admin",
    );
    expect(whatHappened(event({ type: "user.roles_changed", details: { taken: ["rol_gone"] } }), names)).toBe(
      "rol_gone taken away",
    );
    expect(whatHappened(event({ type: "user.roles_changed", details: { roles: [] } }), names)).toBe(
      "Every role taken away",
    );
  });

  it("names the passkey an event is about", () => {
    expect(whatHappened(event({ type: "passkey.removed", details: { name: "YubiKey 5C" } }), names)).toBe(
      "Removed the passkey “YubiKey 5C”",
    );
  });

  it("says who acted when it was not the person", () => {
    const operator = { kind: "person", user_id: "4a7c0e2b-0000-4000-8000-000000000001", client_id: null } as const;
    expect(byWhom(event({}), USER.id, names)).toBeNull();
    expect(byWhom(event({ actor: { ...operator, provisioning_token_id: null } }), USER.id, names)).toBe(
      "By ben@acme.example",
    );
    expect(
      byWhom(
        event({ actor: { kind: "provisioning", user_id: null, client_id: null, provisioning_token_id: "t" } }),
        USER.id,
        names,
      ),
    ).toBe("By a directory");
    expect(
      byWhom(
        event({ actor: { kind: "system", user_id: null, client_id: null, provisioning_token_id: null } }),
        USER.id,
        names,
      ),
    ).toBe("By Clavia");
  });
});

describe("an action on a row", () => {
  it("is a button that opens its confirmation, named for its row, the dialog closed until asked", () => {
    const markup = renderToStaticMarkup(
      <ConsequenceButton
        label="End…"
        accessibleName="End session 9f2c…71e0"
        title="End this session?"
        confirmLabel="End the session"
        action={async () => IDLE}
      />,
    );

    expect(markup).toContain('aria-label="End session 9f2c…71e0"');
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain(">End…</button>");
    expect(markup).not.toContain("End this session?");
  });
});

describe("the Sessions tab", () => {
  it("lists each session with how it began, its applications, and an End… of its own", async () => {
    const { default: Page } = await import("@/app/(console)/users/[userId]/sessions/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("Where Grace is signed in at Clavia.");
    expect(markup).toContain(">Passkey<");
    expect(markup).toContain(">Two-factor<");
    expect(markup).toContain(">Acme Reports</a>");
    expect(markup).toContain("9f2c…71e0");
    expect(markup).toContain('aria-label="End session 9f2c…71e0"');
    expect(markup).toContain("End every session…");
    expect(markup).toContain("cl-btn-danger-outline");
  });

  it("names the scope that ending needs, and offers no button, to an operator without it", async () => {
    signedIn.scopes = ["read:users"];
    const { default: Page } = await import("@/app/(console)/users/[userId]/sessions/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("update:users");
    expect(markup).not.toContain("End every session…");
    expect(markup).not.toContain("End…");
  });

  it("says when the person is signed in nowhere", async () => {
    (signedIn.api.users as Record<string, unknown>).sessions = async () => [];
    const { default: Page } = await import("@/app/(console)/users/[userId]/sessions/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("Not signed in");
    expect(markup).not.toContain("End every session…");
  });
});

describe("the Passkeys tab", () => {
  it("lists the passkeys, each with its Remove…, and the reset beside the authenticator app", async () => {
    const { default: Page } = await import("@/app/(console)/users/[userId]/passkeys/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("MacBook Pro");
    expect(markup).toContain(">Synced<");
    expect(markup).toContain(">Never<");
    expect(markup).toContain('aria-label="Remove passkey MacBook Pro"');
    expect(markup).toContain("Authenticator app and recovery codes");
    expect(markup).toContain("Reset two-factor…");
    expect(markup).not.toContain("account menu");
  });

  it("offers no reset when two-factor is off", async () => {
    (signedIn.api.users as Record<string, unknown>).get = async () => ({
      ...USER,
      mfa_enrolled: false,
      passkey_count: 0,
    });
    (signedIn.api.users as Record<string, unknown>).passkeys = async () => [];
    const { default: Page } = await import("@/app/(console)/users/[userId]/passkeys/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain("No passkeys");
    expect(markup).not.toContain("Reset two-factor…");
  });
});

describe("the Applications and Linked accounts tabs", () => {
  it("mark a third-party application, say an API-less consent is for sign-in only, and offer Withdraw…", async () => {
    (signedIn.api.users as Record<string, unknown>).consents = async () => [
      {
        client_id: "tpc_scanner",
        client_name: "Expense Scanner",
        is_first_party: false,
        audience: null,
        scopes: ["openid"],
        granted_at: "2026-10-04T10:00:00Z",
        updated_at: "2026-10-04T10:00:00Z",
      },
    ];
    const { default: Page } = await import("@/app/(console)/users/[userId]/applications/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain(">Third-party<");
    expect(markup).toContain("None: sign-in only");
    expect(markup).toContain("4 October 2026");
    expect(markup).toContain('aria-label="Withdraw what Expense Scanner was allowed"');
  });

  it("give each linked account its Unlink…, and an empty state without one", async () => {
    const { default: Page } = await import("@/app/(console)/users/[userId]/identities/page");
    expect(await html(Page({ params }))).toContain("None linked");

    (signedIn.api.users as Record<string, unknown>).identities = async () => [
      { connection: "google", subject: "110248559321774920331", email: null, linked_at: "2026-05-02T10:00:00Z" },
    ];
    const markup = await html(Page({ params }));
    expect(markup).toContain("110248559321774920331");
    expect(markup).toContain("None given");
    expect(markup).toContain('aria-label="Unlink google"');
  });
});

describe("the Roles tab", () => {
  const roles = async () => [
    { id: "rol_billing", name: "Billing admin", description: "", provisionable: false, created_at: USER.created_at },
  ];
  const permissions = async () => [
    {
      resource_server_id: "rs_billing",
      resource_server_identifier: "https://api.acme.example/billing",
      value: "refund:invoices",
      description: "Refund an invoice",
      roles: [{ id: "rol_billing", name: "Billing admin" }],
    },
  ];

  it("links each role held, and lists what they grant with the API by its name", async () => {
    signedIn.scopes = [...signedIn.scopes, "read:resource_servers"];
    signedIn.api = {
      ...signedIn.api,
      users: { ...(signedIn.api.users as object), roles, permissions },
      roles: { list: async () => ({ items: await roles(), total: 1, page: 1, per_page: 100 }) },
      resourceServers: { get: async () => ({ name: "Billing API" }) },
    };
    const { default: Page } = await import("@/app/(console)/users/[userId]/roles/page");
    const markup = await html(Page({ params, searchParams: Promise.resolve({}) }));

    expect(markup).toContain("Grace holds what these roles grant");
    expect(markup).toContain('href="/roles/rol_billing"');
    expect(markup).toContain("What Grace may do");
    expect(markup).toContain("refund:invoices");
    expect(markup).toContain(">Billing API</a>");
    expect(markup).toContain("Change roles…");
  });

  it("names the scope changing roles needs, and offers no editor, without it", async () => {
    signedIn.scopes = ["read:users", "read:roles"];
    signedIn.api = { ...signedIn.api, users: { ...(signedIn.api.users as object), roles, permissions } };
    const { default: Page } = await import("@/app/(console)/users/[userId]/roles/page");
    const markup = await html(Page({ params, searchParams: Promise.resolve({}) }));

    expect(markup).toContain("update:roles");
    expect(markup).not.toContain("Change roles…");
    expect(markup).toContain("https://api.acme.example/billing");
  });
});

describe("a person's organizations", () => {
  const INITECH = {
    id: "org_K4q8Zt2Lm6Xp9Wd3",
    name: "initech",
    display_name: "Initech",
    metadata: {},
    created_at: USER.created_at,
  };

  it("lists those they belong to, each with their roles in it", async () => {
    signedIn.scopes = ["read:users", "read:organizations", "read:roles"];
    signedIn.api = {
      ...signedIn.api,
      users: { ...(signedIn.api.users as object), organizations: async () => [INITECH] },
    };
    const { default: Page } = await import("@/app/(console)/users/[userId]/organizations/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain(`href="/organizations/${INITECH.id}"`);
    expect(markup).toContain(`href="/organizations/${INITECH.id}/members/${USER.id}"`);
  });

  it("says when they belong to none, and is restricted without read:organizations", async () => {
    signedIn.scopes = ["read:users", "read:organizations"];
    signedIn.api = { ...signedIn.api, users: { ...(signedIn.api.users as object), organizations: async () => [] } };
    const { default: Page } = await import("@/app/(console)/users/[userId]/organizations/page");
    expect(await html(Page({ params }))).toContain("In no organization");

    signedIn.scopes = ["read:users"];
    expect(await html(Page({ params }))).toContain("read:organizations");
  });

  it("shows what they may do within one of them, and everywhere for an id that is not theirs", async () => {
    signedIn.scopes = ["read:users", "read:roles", "read:organizations"];
    const asked: (string | undefined)[] = [];
    signedIn.api = {
      ...signedIn.api,
      users: {
        ...(signedIn.api.users as object),
        roles: async () => [],
        organizations: async () => [INITECH],
        permissions: async (_: string, organizationId?: string) => {
          asked.push(organizationId);
          return [];
        },
      },
    };
    const { default: Page } = await import("@/app/(console)/users/[userId]/roles/page");

    const within = await html(Page({ params, searchParams: Promise.resolve({ organization: INITECH.id }) }));
    const elsewhere = await html(
      Page({ params, searchParams: Promise.resolve({ organization: "org_Other00000000000" }) }),
    );

    expect(asked).toEqual([INITECH.id, undefined]);
    expect(within).toContain("What Grace may do in Initech");
    expect(within).toContain("Within Initech");
    expect(elsewhere).toContain("What Grace may do<");
  });
});

describe("the Activity tab", () => {
  it("shows the latest events about the person, and opens the audit log filtered on them", async () => {
    signedIn.api = {
      ...signedIn.api,
      auditEvents: {
        list: async () => ({
          items: [
            {
              id: "e1",
              type: "authentication.failed",
              occurred_at: "2026-11-30T10:00:00Z",
              outcome: "failure",
              actor: { kind: "anonymous", user_id: null, client_id: null, provisioning_token_id: null },
              target: { type: "user", id: USER.id },
              details: { reason: "wrong_password" },
              client_address: "192.0.2.77",
              user_agent: null,
            },
          ],
          total: 40,
          page: 1,
          per_page: 25,
        }),
      },
    };
    const { default: Page } = await import("@/app/(console)/users/[userId]/activity/page");
    const markup = await html(Page({ params }));

    expect(markup).toContain(">Refused<");
    expect(markup).toContain("Wrong password");
    expect(markup).toContain("192.0.2.77");
    expect(markup).toContain(`href="/audit?target_type=user&amp;target_id=${USER.id}"`);
    expect(markup).toContain("The latest 1 of 40 events");
  });
});
