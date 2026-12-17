import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ClaviaManagementApi } from "@/adapters/management-api/clavia-management-api";
import { AuditEventDialog } from "@/components/audit/audit-event-dialog";
import { AuditLogTable } from "@/components/audit/audit-log";
import { AUDIT_TARGET_TYPES, targetHref } from "@/components/audit/describe";
import { EVENT_CATEGORIES } from "@/components/audit/filters";
import { NO_NAMES, type AuditNames } from "@/components/audit/names";
import { auditRow } from "@/components/audit/rows";
import { clockTime } from "@/components/audit/when";
import { Verbatim } from "@/components/clavia";
import type { AuditEvent, AuditTargetType, ManagementScope, Page } from "@/core/management/schemas";

// The pages render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const named = vi.hoisted(() => ({ names: null as AuditNames | null }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/audit-names", () => ({ auditNames: async () => named.names }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/audit",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

const { default: AuditPage } = await import("@/app/(console)/audit/page");
const { Events, ExportButton, FilterChips } = await import("@/app/(console)/audit/events");
const { filterChips } = await import("@/app/(console)/audit/chips");
const { auditKey } = await import("@/app/(console)/audit/data");
const { filterQuery, isFiltered, queryFrom } = await import("@/app/(console)/audit/query");

const ADA = "4a7c0e2b-0000-4000-8000-000000000001";
const BEN = "4a7c0e2b-0000-4000-8000-000000000002";
const NOW = Date.parse("2026-12-14T12:00:00Z");

const NAMES: AuditNames = {
  users: { [ADA]: "ada@acme.example", [BEN]: "ben.ito@acme.example" },
  clients: { acme_reports: "Acme Reports", dashboard: "Dashboard" },
  roles: {},
  resourceServers: {},
  webhooks: { "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c": "SIEM export" },
};

function event(changes: Partial<AuditEvent>): AuditEvent {
  return {
    id: "0198f7a1-0000-7000-8000-000000000001",
    type: "client.secret_rotated",
    occurred_at: "2026-12-14T09:12:30Z",
    outcome: "success",
    actor: { kind: "person", user_id: ADA, client_id: "dashboard", provisioning_token_id: null },
    target: { type: "client", id: "acme_reports" },
    details: {},
    client_address: "198.51.100.4",
    user_agent: "Mozilla/5.0 (Macintosh) Safari/19",
    ...changes,
  };
}

const ROTATED = event({});
const SIGNED_IN = event({
  id: "0198f7a1-0000-7000-8000-000000000002",
  type: "authentication.succeeded",
  actor: { kind: "person", user_id: BEN, client_id: "acme_reports", provisioning_token_id: null },
  target: { type: "user", id: BEN },
  details: { amr: ["pwd"], connection: "Username-Password-Authentication" },
  client_address: "203.0.113.9",
});
const REFUSED = event({
  id: "0198f7a1-0000-7000-8000-000000000003",
  type: "authentication.failed",
  outcome: "failure",
  actor: { kind: "anonymous", user_id: null, client_id: null, provisioning_token_id: null },
  target: { type: "user", id: BEN },
  details: { reason: "wrong_password" },
  client_address: "192.0.2.77",
});
const PROVISIONED = event({
  id: "0198f7a1-0000-7000-8000-000000000004",
  type: "user.created",
  actor: {
    kind: "provisioning",
    user_id: null,
    client_id: null,
    provisioning_token_id: "9d1e0000-0000-4000-8000-00000000000a",
  },
  target: { type: "user", id: ADA },
  client_address: null,
  user_agent: null,
});
const KEY_ROTATED = event({
  id: "0198f7a1-0000-7000-8000-000000000005",
  type: "signing_key.rotated",
  actor: { kind: "system", user_id: null, client_id: null, provisioning_token_id: null },
  target: { type: "signing_key", id: "kid-new-0001-abcdefghijkl" },
  details: { retired: "kid-old" },
  client_address: null,
  user_agent: null,
});

const page = (items: AuditEvent[], total = items.length): Page<AuditEvent> => ({ items, total, page: 1, per_page: 50 });

const html = async (element: React.ReactElement | Promise<React.ReactElement | null>) =>
  renderToStaticMarkup(await element)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

let listed: unknown[] = [];

beforeEach(() => {
  signedIn.scopes = ["read:audit_events", "read:users", "read:clients", "read:webhooks"];
  listed = [];
  signedIn.api = {
    auditEvents: {
      list: async (query: unknown) => {
        listed.push(query);
        return page([ROTATED, SIGNED_IN, REFUSED, PROVISIONED, KEY_ROTATED], 1412);
      },
    },
  };
  named.names = NAMES;
});

/** Every target type the contract names (`AuditTargetType`): the compiler refuses this list if one is missing. */
const CONTRACT_TARGETS = {
  user: "4a7c0e2b-0000-4000-8000-000000000001",
  client: "acme_reports",
  resource_server: "rs_reports",
  role: "rol_auditors",
  connection: "okta-acme",
  signing_key: "kid-1",
  encryption_key: "kid-2",
  saml_key: "kid-3",
  initial_access_token: "5d0e3c1a-7b2f-4e9d-8a6c-0f1e2d3cb81f",
  provisioning_token: "9d1e0000-0000-4000-8000-00000000000a",
  webhook: "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c",
  tenant: "8d1f4b6e-2a7c-4e93-b5d0-6c3a9f1e7b24",
  organization: "org_K4q8Zt2Lm6Xp9Wd3",
  custom_domain: "6b1f9d2e-4c3a-4e8b-9a7d-2f5e8c1b0a93",
} satisfies Record<AuditTargetType, string>;

/** A value as Verbatim prints it: hyphens kept with the character after them. */
const verbatim = (value: string) => renderToStaticMarkup(<Verbatim value={value} />);

describe("the audit log's target filter", () => {
  it("knows every target type the contract names", () => {
    expect([...AUDIT_TARGET_TYPES].sort()).toEqual(Object.keys(CONTRACT_TARGETS).sort());
  });

  // Each kind of target the filter shows is applied: it reaches Clavia as target_type with its target_id.
  it.each(Object.entries(CONTRACT_TARGETS))("applies a %s target, with its id", async (type, id) => {
    const query = queryFrom({ target_type: type, target_id: id });
    expect(query.target).toEqual({ type, id });

    const requests: URL[] = [];
    const api = new ClaviaManagementApi("https://management.clavia.test", "the-token", (async (input: RequestInfo) => {
      requests.push(new URL(typeof input === "string" ? input : input.url));
      return new Response(JSON.stringify(page([])), { headers: { "Content-Type": "application/json" } });
    }) as typeof fetch);
    await api.auditEvents.list(query);

    expect(requests[0]?.searchParams.get("target_type")).toBe(type);
    expect(requests[0]?.searchParams.get("target_id")).toBe(id);
  });

  it("applies nothing for a target without its id, or of a kind the contract does not name", () => {
    expect(queryFrom({ target_type: "webhook" }).target).toBeUndefined();
    expect(queryFrom({ target_type: "webhook", target_id: "" }).target).toBeUndefined();
    expect(queryFrom({ target_type: "vault", target_id: "v1" }).target).toBeUndefined();
  });
});

describe("the audit log's other filters", () => {
  it("applies a kind of event as the types it stands for, within what Clavia takes in one parameter", () => {
    for (const category of EVENT_CATEGORIES) {
      expect(queryFrom({ event: category.key }).types).toEqual(category.types);
      expect(category.types.join(",").length).toBeLessThanOrEqual(1024);
    }
    expect(queryFrom({ event: "keys" }).types).toContain("saml_key.rotated");
    expect(queryFrom({ event: "settings" }).types).toContain("webhook.disabled");
  });

  it("applies one known type, and a kind over a type; an unknown one is left out", () => {
    expect(queryFrom({ type: "authentication.failed" }).types).toEqual(["authentication.failed"]);
    expect(queryFrom({ type: "vault.sealed" }).types).toBeUndefined();
    expect(queryFrom({ event: "tokens", type: "user.created" }).types).toEqual(["token.issued"]);
  });

  it("applies the outcome, the period from now, the person and the application", () => {
    const query = queryFrom(
      { outcome: "failure", period: "24h", actor_user_id: ADA, client_id: "acme_reports", page: "3" },
      NOW,
    );

    expect(query).toMatchObject({
      page: 3,
      perPage: 50,
      outcome: "failure",
      since: new Date(NOW - 24 * 3600 * 1000),
      actorUserId: ADA,
      clientId: "acme_reports",
    });
    expect(queryFrom({ outcome: "maybe", period: "1y" })).toEqual({ page: 1, perPage: 50 });
  });

  it("says whether the log is filtered, and carries the filters without the page", () => {
    expect(isFiltered({})).toBe(false);
    expect(isFiltered({ page: "2" })).toBe(false);
    expect(isFiltered({ period: "7d" })).toBe(true);
    expect(filterQuery({ event: "keys", period: "7d", page: "4" })).toBe("?event=keys&period=7d");
    expect(filterQuery({ page: "4" })).toBe("");
  });
});

describe("the audit log page", () => {
  it("has its head, its three filters and the export with the filters on screen", async () => {
    const markup = await html(AuditPage({ searchParams: Promise.resolve({ event: "refusals", page: "2" }) }));

    expect(markup).toContain('<h1 class="cl-head-title">Audit log</h1>');
    expect(markup).toContain("Everything recorded: sign-ins and refusals, tokens, consents");
    expect(markup).toContain('aria-label="Event"');
    expect(markup).toContain('aria-label="Outcome"');
    expect(markup).toContain('aria-label="Period"');
    for (const category of EVENT_CATEGORIES) expect(markup).toContain(`>${category.label}</option>`);
    expect(markup).toContain('<optgroup label="Webhooks">');
    expect(markup).toContain(">Any time</option>");
    expect(markup).toContain('href="/dashboard/audit/export?event=refusals"');
    expect(markup).toContain("Export CSV");
  });

  it("is restricted without read:audit_events", async () => {
    signedIn.scopes = [];

    const markup = await html(AuditPage({ searchParams: Promise.resolve({}) }));

    expect(markup).toContain("read:audit_events");
    expect(markup).not.toContain("Export CSV");
  });

  it("lists the events: when, the event, who, to what, from where, and a way into each", async () => {
    const search = { period: "24h" };
    const markup = await html(Events({ search, searchKey: auditKey(search) }));

    for (const column of ["When", "Event", "Who", "To what", "From"]) expect(markup).toContain(`>${column}</th>`);
    expect(markup).toContain('<a href="/applications/acme_reports"><span>Acme Reports</span></a>');
    expect(markup).toContain('<span class="cl-sub">Application</span>');
    expect(markup).toContain("ada@acme.example");
    expect(markup).toContain("Through Dashboard");
    expect(markup).toContain("Signed in");
    expect(markup).toContain("Refused");
    expect(markup).toContain("Wrong password");
    expect(markup).toContain("A directory");
    expect(markup).toContain("Provisioning token 9d1e0000…");
    expect(markup).toContain('<a href="/keys">');
    expect(markup).toContain('<span class="cl-mono">203.0.113.9</span>');
    expect(markup).toContain('aria-label="Open Secret rotated, 2026-12-14T09:12:30Z"');
    expect(markup).toContain("1–50 of 1,412");
    expect(listed[0]).toMatchObject({ page: 1, perPage: 50 });
  });

  it("says nothing matches the filters, with the way back, or that nothing is recorded yet", async () => {
    signedIn.api = { auditEvents: { list: async () => page([]) } };

    const filtered = await html(Events({ search: { outcome: "failure" }, searchKey: "{}" }));
    expect(filtered).toContain("Nothing matches");
    expect(filtered).toContain('href="/audit"');
    expect(filtered).toContain("Clear filters");

    const empty = await html(Events({ search: {}, searchKey: "{}" }));
    expect(empty).toContain("Nothing recorded yet");
    expect(empty).not.toContain("Clear filters");
  });

  it("names the filters no select shows as chips, each removable, and clears them all", async () => {
    const search = { target_type: "webhook", target_id: "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c", actor_user_id: ADA };
    const markup = await html(FilterChips({ search }));

    expect(markup).toContain("Webhook SIEM export");
    expect(markup).toContain("By ada@acme.example");
    expect(markup).toContain(`href="/audit?actor_user_id=${ADA}"`);
    expect(markup).toContain('href="/audit?target_type=webhook&target_id=6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c"');
    expect(markup).toContain('aria-label="Remove the filter By ada@acme.example"');
    expect(markup).toContain("Clear filters");
    expect(await FilterChips({ search: {} })).toBeNull();
  });

  it("names a chip by the start of its id where the operator may not read its name", () => {
    expect(filterChips({ client_id: "tpc_9f2b7d1c" }, NO_NAMES)).toEqual([
      { label: "Through tpc_9f2b7d1c", remove: "/audit" },
    ]);
    expect(filterChips({ target_type: "signing_key", target_id: "kid-0123456789abcdef" }, NO_NAMES)).toEqual([
      { label: "Signing key kid-0123…", remove: "/audit" },
    ]);
  });

  it("offers the export while it holds the events, and says why not past ten thousand", async () => {
    const search = { event: "tokens" };
    const offered = await html(ExportButton({ search, searchKey: auditKey(search) }));
    expect(offered).toContain('href="/dashboard/audit/export?event=tokens"');

    signedIn.api = { auditEvents: { list: async () => page([ROTATED], 10_001) } };
    const refused = await html(ExportButton({ search, searchKey: "{}" }));
    expect(refused).not.toContain("href=");
    expect(refused).toContain("disabled");
    expect(refused).toContain("10,001 events: an export holds 10,000 at most. Narrow the period or the filters.");
  });
});

describe("an event's row", () => {
  it("names who acted, through what, and what to, with links where each has a page", () => {
    const row = auditRow(ROTATED, NAMES);

    expect(row.who).toEqual({
      label: "ada@acme.example",
      href: `/users/${ADA}`,
      sub: "Through Dashboard",
      mono: false,
    });
    expect(row.through).toMatchObject({ label: "Dashboard", href: "/applications/dashboard" });
    expect(row.target).toMatchObject({ label: "Acme Reports", href: "/applications/acme_reports", sub: "Application" });
    expect(row.everything.map((link) => link.label)).toEqual([
      "Everything about Acme Reports",
      "Everything by ada@acme.example",
      "Everything through Dashboard",
    ]);
    expect(row.everything[0]?.href).toBe("/audit?target_type=client&target_id=acme_reports");
  });

  it("keeps ids where the operator may not read names, and says why a sign-in was refused", () => {
    const row = auditRow(REFUSED, NO_NAMES);

    expect(row.who).toMatchObject({ label: "Someone not signed in", href: null, sub: "Wrong password" });
    expect(row.target).toMatchObject({ label: "4a7c0e2b…", mono: true, href: `/users/${BEN}` });
    expect(row.everything.map((link) => link.label)).toEqual(["Everything about 4a7c0e2b…"]);
  });

  it("names the system actor Clavia: a shell command or the server on its own, nobody in the dashboard", () => {
    const system = { kind: "system", user_id: null, client_id: null, provisioning_token_id: null } as const;
    const row = auditRow(event({ actor: system }), NAMES);

    expect(row.who).toEqual({ label: "Clavia", href: null, sub: "From the shell, or on its own", mono: false });
  });

  it("links a key, a token and a webhook to where they are listed", () => {
    expect(targetHref("signing_key", "k")).toBe("/keys");
    expect(targetHref("saml_key", "k")).toBe("/keys/saml");
    expect(targetHref("initial_access_token", "t")).toBe("/self-registration");
    expect(targetHref("provisioning_token", "t", { connection: "okta acme" })).toBe(
      "/connections/okta%20acme/provisioning",
    );
    expect(targetHref("provisioning_token", "t")).toBeNull();
    expect(targetHref("webhook", "w1")).toBe("/webhooks/w1");
    expect(targetHref("tenant", "t1")).toBe("/tenants/t1");
    expect(targetHref("custom_domain", "d1")).toBe("/custom-domains/d1");
    expect(targetHref("organization", "org_1")).toBe("/organizations/org_1");
    expect(
      auditRow(event({ target: { type: "webhook", id: "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c" } }), NAMES).target,
    ).toMatchObject({ label: "SIEM export", sub: "Webhook" });
  });
});

describe("an event's detail", () => {
  it("shows the event whole: type, outcome, who, through, to what, from, browser, details, ID and the links", async () => {
    const markup = await html(
      <AuditEventDialog
        row={auditRow(event({ details: { fields: ["name", "redirect_uris"] } }), NAMES)}
        open
        onClose={() => {}}
      />,
    );

    expect(markup).toContain(">Secret rotated</h2>");
    expect(markup).toContain("14 December 2026 at 09:12:30 UTC");
    expect(markup).toContain('<span class="cl-mono">client.secret_rotated</span>');
    expect(markup).toContain("Succeeded");
    for (const fact of ["Who", "Through", "To what", "From", "Browser", "Fields", "Event ID"]) {
      expect(markup).toContain(`<dt>${fact}</dt>`);
    }
    expect(markup).toContain("name, redirect_uris");
    expect(markup).toContain("Mozilla/5.0 (Macintosh) Safari/19");
    expect(markup).toContain(verbatim("0198f7a1-0000-7000-8000-000000000001"));
    expect(markup).toContain('href="/audit?actor_user_id=4a7c0e2b-0000-4000-8000-000000000001"');
    expect(markup).toContain("Everything through Dashboard");
    expect(markup).toContain(">Close</button>");
  });

  it("says a failure failed, and leaves out what it does not know", async () => {
    const markup = await html(<AuditEventDialog row={auditRow(KEY_ROTATED, NAMES)} open onClose={() => {}} />);

    expect(markup).toContain("Succeeded");
    expect(markup).not.toContain("<dt>Through</dt>");
    expect(markup).toContain("<dt>Browser</dt><dd>—</dd>");

    const failed = await html(<AuditEventDialog row={auditRow(REFUSED, NAMES)} open onClose={() => {}} />);
    expect(failed).toContain("Failed");
  });

  it("is listed without breaking for a type and a target the dashboard does not know", async () => {
    const strange = event({
      type: "vault.sealed" as AuditEvent["type"],
      target: { type: "vault" as AuditTargetType, id: "v1" },
    });
    const markup = await html(<AuditLogTable rows={[auditRow(strange, NO_NAMES)]} caption="Events" />);

    expect(markup).toContain("vault.sealed");
    expect(markup).toContain("vault");
    expect(markup).not.toContain("undefined");
  });
});

describe("when an event happened", () => {
  const now = new Date("2026-12-14T12:00:00Z");

  it("is the time to the second today, the day and minute this year, the date before", () => {
    expect(clockTime(new Date("2026-12-14T09:41:07Z"), now, "UTC")).toBe("09:41:07");
    expect(clockTime(new Date("2026-12-12T09:41:07Z"), now, "UTC")).toBe("12 Dec, 09:41");
    expect(clockTime(new Date("2025-03-02T09:41:07Z"), now, "UTC")).toBe("2 Mar 2025");
  });

  it("is the day and the minute where the reader's day is not known", () => {
    expect(clockTime(new Date("2026-12-14T09:41:07Z"), null, "UTC")).toBe("14 Dec, 09:41");
  });
});
