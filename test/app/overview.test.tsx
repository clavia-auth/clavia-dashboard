import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  APPLICATIONS,
  auditFigureHref,
  auditFigureQuery,
  CHANGE_TYPES,
  overviewGaps,
  PEOPLE,
  REFUSED_SIGN_INS,
  SIGN_INS,
} from "@/app/(console)/_overview/figures";
import { busiestAddress, reasonLabel, refusalReasons } from "@/app/(console)/_overview/refusals";
import { greetingAt } from "@/app/(console)/_overview/greeting";
import { PostureBoard } from "@/app/(console)/_overview/posture-board";
import { queryFrom, type Search } from "@/app/(console)/audit/query";
import type { AuditQuery, ListQuery } from "@/core/management/management-api";
import type { AuditEvent, ManagementScope } from "@/core/management/schemas";
import type { PostureLine } from "@/core/posture";

import { renderWhole } from "../support/render";

const NOW = Date.parse("2026-12-13T09:30:00Z");
const DAY = 86_400_000;
const at = (offset: number) => new Date(NOW + offset).toISOString();

const state = vi.hoisted(() => ({
  scopes: [] as string[],
  amr: ["hwk", "mfa"] as string[],
  api: {} as Record<string, unknown>,
  audits: [] as unknown[],
  registration: null as null | { id: string; format: string; mfaPolicy: string },
  breachedPasswordCheck: false,
}));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: {
      can: (scope: string) => state.scopes.includes(scope),
      displayName: "Ada Lovelace",
      identity: { subject: "3f2a91c0", name: "Ada Lovelace", email: "ada@acme.example" },
    },
    api: state.api,
    amr: state.amr,
    signedInAt: NOW - 3600_000,
  }),
}));
vi.mock("@/server/load", () => ({ load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/config", () => ({
  config: () => ({
    environment: "Production",
    issuer: new URL("https://auth.acme.example"),
    managementApi: new URL("https://management.acme.example/api/v1"),
  }),
}));
vi.mock("@/server/management-api-registration", () => ({ managementApiRegistration: async () => state.registration }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => {}, notFound: () => {}, redirect: () => {} }));

const { default: OverviewPage } = await import("@/app/(console)/page");

/** A refused sign-in, as Clavia records it. */
const refusal = (id: number, reason: string, address: string | null = "198.51.100.7") =>
  ({
    id: `e${id}`,
    type: "authentication.failed",
    occurred_at: at(-id * 60_000),
    outcome: "failure",
    actor: { kind: "anonymous", user_id: null, client_id: null, provisioning_token_id: null },
    target: null,
    details: { reason },
    client_address: address,
    user_agent: null,
  }) as AuditEvent;

const REFUSALS = [
  refusal(1, "wrong_password", "203.0.113.24"),
  refusal(2, "wrong_password", "203.0.113.24"),
  refusal(3, "throttled", "203.0.113.24"),
  refusal(4, "wrong_second_factor"),
];

const CHANGE = {
  id: "c1",
  type: "client.secret_rotated",
  occurred_at: at(-12 * 60_000),
  outcome: "success",
  actor: { kind: "person", user_id: "u-ada", client_id: null, provisioning_token_id: null },
  target: { type: "client", id: "acme-reports" },
  details: {},
  client_address: null,
  user_agent: null,
} as AuditEvent;

function fakeApi() {
  state.audits = [];
  state.api = {
    auditEvents: {
      list: async (query: AuditQuery) => {
        state.audits.push(query);
        const types = query.types ?? [];
        if (types.length > 1) return { items: [CHANGE], total: 1, page: 1, per_page: 8 };
        if (types[0] === "authentication.failed") {
          return query.perPage === 1
            ? { items: [], total: REFUSALS.length, page: 1, per_page: 1 }
            : { items: REFUSALS, total: REFUSALS.length, page: 1, per_page: 100 };
        }
        return { items: [], total: query.until === undefined ? 1284 : 120, page: 1, per_page: 1 };
      },
    },
    users: {
      list: async (query: ListQuery) => ({ items: [], total: 18402, page: 1, per_page: query.perPage }),
      get: async () => ({ email: "ada@acme.example" }),
    },
    clients: {
      list: async () => ({
        items: [
          { client_id: "acme-reports", name: "Acme Reports", require_pkce: true },
          { client_id: "legacy", name: "Legacy portal", require_pkce: false },
        ],
        total: 23,
        page: 1,
        per_page: 100,
      }),
      get: async () => ({ name: "Acme Reports" }),
    },
    provisioningTokens: {
      list: async () => ({
        items: [
          {
            id: "pt1",
            connection: "acme-workforce",
            description: "Okta",
            state: "active",
            expiring_soon: true,
            expires_at: at(9 * DAY - 60_000),
          },
        ],
        total: 1,
        page: 1,
        per_page: 100,
      }),
    },
    webhooks: {
      list: async () => [
        {
          id: "w1",
          description: "SIEM export",
          url: "https://siem.acme.example/hooks",
          is_enabled: true,
          disabled_reason: null,
          failing_since: at(-3 * 3600_000),
        },
      ],
    },
    signingKeys: {
      list: async () => [
        { status: "next", created_at: at(-31 * DAY) },
        { status: "active", created_at: at(-120 * DAY) },
      ],
    },
    connections: { passwordScreening: async () => ({ breached_password_check: state.breachedPasswordCheck }) },
  };
}

const ALL = [
  "read:audit_events",
  "read:users",
  "read:clients",
  "read:provisioning_tokens",
  "read:webhooks",
  "read:signing_keys",
  "read:resource_servers",
  "read:connections",
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  state.scopes = ALL;
  state.amr = ["hwk", "mfa"];
  state.registration = { id: "rs_management", format: "jwt", mfaPolicy: "required" };
  state.breachedPasswordCheck = false;
  fakeApi();
});

afterEach(() => {
  vi.useRealTimers();
});

/** The audit log's own reading of a figure's link, as the page would parse its address. */
function auditPageQuery(href: string): AuditQuery {
  const search = Object.fromEntries(new URL(href, "https://management.acme.example/dashboard").searchParams) as Search;
  return queryFrom(search);
}

describe("the overview's figures open the set they count", () => {
  it("the sign-ins: the audit log on the same type, from the same instant", () => {
    const counted = auditFigureQuery(SIGN_INS, NOW);
    const opened = auditPageQuery(auditFigureHref(SIGN_INS));

    expect(auditFigureHref(SIGN_INS)).toBe("/audit?type=authentication.succeeded&period=24h");
    expect(opened.types).toEqual(counted.types);
    expect(opened.since).toEqual(counted.since);
    expect(counted.since).toEqual(new Date(NOW - DAY));
    expect(opened.until).toBeUndefined();
    expect(opened.outcome).toBeUndefined();
  });

  it("the refused sign-ins: the audit log on the same type, from the same instant", () => {
    const counted = auditFigureQuery(REFUSED_SIGN_INS, NOW);
    const opened = auditPageQuery(auditFigureHref(REFUSED_SIGN_INS));

    expect(auditFigureHref(REFUSED_SIGN_INS)).toBe("/audit?type=authentication.failed&period=24h");
    expect(opened.types).toEqual(counted.types);
    expect(opened.since).toEqual(counted.since);
  });

  it("the people: every user, counted unfiltered and listed unfiltered", () => {
    expect(PEOPLE.href).toBe("/users");
    expect(new URL(PEOPLE.href, "https://x.example").search).toBe("");
    expect(PEOPLE.query).toEqual({ perPage: 1 });
  });

  it("the applications: every application, counted unfiltered and listed unfiltered", () => {
    expect(APPLICATIONS.href).toBe("/applications");
    expect(new URL(APPLICATIONS.href, "https://x.example").search).toBe("");
    expect(APPLICATIONS.query).toEqual({ perPage: 1 });
  });

  it("are counted with those very queries when the page renders", async () => {
    await renderWhole(await OverviewPage());

    expect(state.audits).toContainEqual(auditFigureQuery(SIGN_INS, NOW));
    expect(state.audits).toContainEqual(auditFigureQuery(REFUSED_SIGN_INS, NOW));
  });
});

describe("the overview", () => {
  it("greets the operator, says how many things need attention, and shows those first with their one action", async () => {
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toContain("Welcome, Ada Lovelace");
    expect(markup).toContain('Production. <strong class="cl-attention-text">2 things need your attention.</strong>');
    expect(markup).toContain("Needs attention · 2");
    expect(markup).toContain("All checks · 6");
    expect(markup).toContain("The provisioning token “Okta” for acme-workforce expires in 9 days");
    expect(markup).toContain('href="/connections/acme-workforce/provisioning"');
    expect(markup).toContain("The webhook “SIEM export” has been failing for 3 hours");
    expect(markup).toContain('href="/webhooks/w1/deliveries"');
    // What is in place waits for All checks.
    expect(markup).not.toContain("Operators must sign in with a second factor");
  });

  it("links each figure to the page that lists it, with the period it counts", async () => {
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toMatch(
      /<a class="cl-figure" href="\/audit\?type=authentication\.succeeded&period=24h"><span class="cl-figure-label">Sign-ins · 24 h<\/span><span class="cl-metric">1,284<\/span>/,
    );
    expect(markup).toMatch(
      /<a class="cl-figure" href="\/audit\?type=authentication\.failed&period=24h"><span class="cl-figure-label">Refused sign-ins · 24 h<\/span><span class="cl-metric">4<\/span>/,
    );
    expect(markup).toContain('3 came from one address, <span class="cl-mono">203.0.113.24</span>');
    expect(markup).toMatch(
      /href="\/users"><span class="cl-figure-label">People<\/span><span class="cl-metric">18,402</,
    );
    expect(markup).toMatch(
      /href="\/applications"><span class="cl-figure-label">Applications<\/span><span class="cl-metric">23</,
    );
  });

  it("charts the week, says why sign-ins were refused, and opens the same refusals in the audit log", async () => {
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toContain("Sign-ins, last 7 days");
    expect(markup).toContain("<caption>Sign-ins and refused sign-ins by day</caption>");
    expect(markup).toContain("Signed in · 840");
    expect(markup).toContain("Why sign-ins were refused · 24 h");
    expect(markup).toMatch(/Wrong password<\/span><span class="cl-reason-count">2</);
    expect(markup).toMatch(/Too many attempts<\/span><span class="cl-reason-count">1</);
    expect(markup).toContain(
      'href="/audit?type=authentication.failed&period=24h">Open these 4 events in the audit log',
    );
  });

  it("lists what changed recently, by whom and to what", async () => {
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toContain("What changed recently");
    expect(markup).toContain("ada@acme.example");
    expect(markup).toContain('Secret rotated: <a href="/applications/acme-reports">Acme Reports</a>');
    expect(markup).toContain('<span class="cl-badge">Applications</span>');
    expect(state.audits).toContainEqual({ perPage: 8, types: CHANGE_TYPES });
  });

  it("says when breached passwords are not screened, from what the server reports", async () => {
    state.scopes = ["read:connections"];
    const off = await renderWhole(await OverviewPage());

    expect(off).toContain("Breached-password screening is off");
    expect(off).toContain("Turn on CLAVIA_BREACHED_PASSWORD_CHECK on the server");

    state.breachedPasswordCheck = true;
    const on = await renderWhole(await OverviewPage());

    expect(on).toContain("Breached passwords are refused");
    expect(on).not.toContain("Breached-password screening is off");
  });

  it("gives an operator without the audit trail what their scopes allow, and names what is missing", async () => {
    state.scopes = ["read:users"];
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toContain('<span class="cl-figure-label">People</span>');
    expect(markup).not.toContain("Sign-ins · 24 h");
    expect(markup).not.toContain("What changed recently");
    expect(markup).toContain("Some of the overview is not shown");
    expect(markup).toContain(
      'Your roles do not grant <code class="cl-word">read:audit_events</code>, which shows the sign-ins, why they were refused and what changed recently.',
    );
    expect(markup).toContain('<code class="cl-word">read:clients</code>, which shows how many applications there are.');
    expect(markup).toContain(
      "Your roles do not grant read:provisioning_tokens, read:webhooks, read:signing_keys, read:resource_servers, read:connections and read:clients, so the checks they need are not shown.",
    );
    expect(markup).toContain("No check could be run.");
    expect(markup).not.toContain("Nothing needs your attention.");
    expect(markup).not.toContain("All checks");
    expect(state.audits).toEqual([]);
  });

  it("says when Clavia does not answer a check, and keeps the others", async () => {
    state.api.webhooks = { list: async () => Promise.reject(new Error("down")) };
    const markup = await renderWhole(await OverviewPage());

    expect(markup).toContain("One check could not be read: Clavia did not answer.");
    expect(markup).toContain("Needs attention · 1");
  });
});

describe("the posture board", () => {
  const line = (key: string, state: PostureLine["state"], action: PostureLine["action"] = null): PostureLine => ({
    key,
    state,
    title: `Title ${key}`,
    body: `Body ${key}`,
    action,
  });

  it("shows what needs attention, each with its one action, and every check on demand", () => {
    const markup = renderToStaticMarkup(
      <PostureBoard
        lines={[line("a", "attention", { label: "Fix it", href: "/keys" }), line("b", "in-place")]}
        footnote={null}
      />,
    );

    expect(markup).toContain('<button type="button" aria-pressed="true">Needs attention · 1</button>');
    expect(markup).toContain('<button type="button" aria-pressed="false">All checks · 2</button>');
    expect(markup).toContain("Title a");
    expect(markup).toContain('<a class="cl-btn cl-btn-primary cl-btn-sm" href="/keys">Fix it</a>');
    expect(markup).not.toContain("Title b");
  });

  it("shows every check at once when nothing needs attention", () => {
    const markup = renderToStaticMarkup(<PostureBoard lines={[line("b", "in-place")]} footnote="Missing." />);

    expect(markup).toContain('aria-pressed="true">All checks');
    expect(markup).toContain("Title b");
    expect(markup).toContain('<p class="cl-posture-note">Missing.</p>');
  });
});

describe("why sign-ins were refused", () => {
  it("groups the refusals by the reason Clavia recorded, the most frequent first", () => {
    expect(refusalReasons(REFUSALS)).toEqual([
      { reason: "wrong_password", label: "Wrong password", count: 2 },
      { reason: "throttled", label: "Too many attempts", count: 1 },
      { reason: "wrong_second_factor", label: "Wrong second factor", count: 1 },
    ]);
  });

  it("names a reason it does not know by its own name, and a missing one as such", () => {
    expect(reasonLabel("new_reason")).toBe("new_reason");
    expect(reasonLabel(null)).toBe("No reason recorded");
    expect(reasonLabel("toString")).toBe("toString");
  });

  it("finds the address most refusals came from, only when it sent more than one", () => {
    expect(busiestAddress(REFUSALS)).toEqual({ address: "203.0.113.24", count: 3 });
    expect(busiestAddress([refusal(1, "x", "a"), refusal(2, "x", "b"), refusal(3, "x", null)])).toBeNull();
  });
});

describe("the overview's parts", () => {
  it("asks the audit API for the changes in one request, within its 1024 characters", () => {
    expect(CHANGE_TYPES.join(",").length).toBeLessThanOrEqual(1024);
    expect(CHANGE_TYPES).not.toContain("authentication.succeeded");
    expect(new Set(CHANGE_TYPES).size).toBe(CHANGE_TYPES.length);
  });

  it("names each part an operator's roles keep from them, with its scope", () => {
    const can = (granted: string[]) => (scope: ManagementScope) => granted.includes(scope);

    expect(overviewGaps(can(ALL))).toEqual([]);
    expect(overviewGaps(can([])).map((gap) => gap.scope)).toEqual(["read:audit_events", "read:users", "read:clients"]);
  });

  it("greets by the time of day", () => {
    expect([greetingAt(8), greetingAt(12), greetingAt(17), greetingAt(18)]).toEqual([
      "Good morning",
      "Good afternoon",
      "Good afternoon",
      "Good evening",
    ]);
  });
});
