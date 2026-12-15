import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConsequenceDialog } from "@/components/clavia";
import { EventPicker } from "@/components/webhooks/event-picker";
import type { AuditEvent, ManagementScope, Page, Webhook, WebhookDelivery } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

// The pages render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));
const clock = vi.hoisted(() => ({ now: Date.parse("2026-12-14T12:00:00Z") }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("@/server/audit-names", () => ({
  auditNames: async () => ({
    users: { "4a7c0e2b-0000-4000-8000-000000000001": "ada@acme.example" },
    clients: {},
    roles: {},
    resourceServers: {},
    webhooks: {},
  }),
}));
vi.mock("@/app/(console)/webhooks/data", () => ({ renderedAt: () => clock.now }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/webhooks/6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// The actions are a "use server" module: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/webhooks/actions", () => ({
  createWebhook: async () => IDLE,
  updateWebhook: async () => IDLE,
  setWebhookEnabled: async () => IDLE,
  rotateWebhookSecret: async () => IDLE,
  testWebhook: async () => IDLE,
  deleteWebhook: async () => IDLE,
}));

const { default: WebhooksPage } = await import("@/app/(console)/webhooks/page");
const { WebhooksList } = await import("@/app/(console)/webhooks/webhooks-list");
const { WebhookSecretDialog } = await import("@/app/(console)/webhooks/webhook-secret-dialog");
const { default: WebhookLayout } = await import("@/app/(console)/webhooks/[webhookId]/layout");
const { default: SettingsPage } = await import("@/app/(console)/webhooks/[webhookId]/page");
const { WebhookSettingsForm } = await import("@/app/(console)/webhooks/[webhookId]/settings-form");
const { default: DeliveriesPage } = await import("@/app/(console)/webhooks/[webhookId]/deliveries/page");
const { DeliveriesList } = await import("@/app/(console)/webhooks/[webhookId]/deliveries/deliveries-list");
const { default: ActivityPage } = await import("@/app/(console)/webhooks/[webhookId]/activity/page");
const { whatHappened } = await import("@/app/(console)/webhooks/[webhookId]/activity/what-happened");
const { deleteDialog, rotateDialog, switchOffDialog, switchOnDialog, webhookMenu } =
  await import("@/app/(console)/webhooks/[webhookId]/words");

const ID = "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c";

function webhook(changes: Partial<Webhook>): Webhook {
  return {
    id: ID,
    url: "https://siem.acme.example/ingest/clavia",
    description: "SIEM export",
    events: ["*"],
    is_enabled: true,
    disabled_reason: null,
    disabled_at: null,
    failing_since: null,
    previous_secret_until: null,
    created_at: "2026-08-14T09:00:00Z",
    updated_at: "2026-12-14T09:00:00Z",
    ...changes,
  };
}

const SIEM = webhook({});
const FAILING = webhook({ failing_since: "2026-12-14T09:00:00Z" });
const SLACK = webhook({
  id: "8c1f6d0b-3a5e-4b2f-8c4d-9e0f1a2b3c4d",
  url: "https://hooks.slack.com/services/T0/B0/x",
  description: "",
  events: ["user.created", "user.deleted"],
  is_enabled: false,
  disabled_reason: "operator",
});

function delivery(changes: Partial<WebhookDelivery>): WebhookDelivery {
  return {
    id: "d0000000-0000-4000-8000-000000000001",
    event_id: "0198f7a1-0000-7000-8000-000000000001",
    event_type: "user.created",
    status: "succeeded",
    attempts: 1,
    next_attempt_at: null,
    last_status_code: 200,
    last_duration_ms: 87,
    last_failure: null,
    created_at: "2026-12-14T06:31:00Z",
    ended_at: "2026-12-14T06:31:01Z",
    ...changes,
  };
}

const RETRYING = delivery({
  id: "d0000000-0000-4000-8000-000000000002",
  event_type: "client.secret_rotated",
  status: "pending",
  attempts: 4,
  next_attempt_at: "2026-12-14T12:05:00Z",
  last_status_code: 503,
  last_duration_ms: 212,
  last_failure: "status",
  ended_at: null,
});

const deliveries = (items: WebhookDelivery[], total = items.length): Page<WebhookDelivery> => ({
  items,
  total,
  page: 1,
  per_page: 25,
});

const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const params = Promise.resolve({ webhookId: ID });
const ALL: ManagementScope[] = [
  "read:webhooks",
  "create:webhooks",
  "update:webhooks",
  "delete:webhooks",
  "read:audit_events",
];

beforeEach(() => {
  signedIn.scopes = [...ALL];
  signedIn.api = {
    webhooks: {
      list: async () => [SIEM, SLACK],
      get: async () => SIEM,
      deliveries: async () => deliveries([RETRYING, delivery({})], 214),
    },
    auditEvents: { list: async () => ({ items: [], total: 0, page: 1, per_page: 25 }) },
  };
});

describe("the webhooks list", () => {
  it("has its head with Add webhook, with create:webhooks and read:audit_events", async () => {
    const markup = await html(WebhooksPage());

    expect(markup).toContain('<h1 class="cl-head-title">Webhooks</h1>');
    expect(markup).toContain("signed as Standard Webhooks. Twenty at most.");
    expect(markup).toContain("Add webhook");
  });

  it("offers no Add webhook without read:audit_events, and is restricted without read:webhooks", async () => {
    signedIn.scopes = ["read:webhooks", "create:webhooks"];
    expect(await html(WebhooksPage())).not.toContain("Add webhook");

    signedIn.scopes = [];
    expect(await html(WebhooksPage())).toContain("read:webhooks");
  });

  it("lists each webhook: name and address, state, events, added, and how many of twenty", async () => {
    const markup = await html(<WebhooksList webhooks={[FAILING, SLACK]} canCreate now={clock.now} />);

    expect(markup).toContain(`<a href="/webhooks/${ID}">SIEM export<span class="cl-sub cl-mono cl-break">`);
    expect(markup).toContain("https://siem.acme.example/ingest/clavia");
    expect(markup).toContain("hooks.slack.com");
    expect(markup).toContain("Failing");
    expect(markup).toContain('class="cl-chip cl-chip-recommended"');
    expect(markup).toContain("Every event");
    expect(markup).toContain("2 event types");
    expect(markup).toContain("2 of 20");
  });

  it("says there are none, pointing at the head's button rather than repeating it", async () => {
    const markup = await html(<WebhooksList webhooks={[]} canCreate now={clock.now} />);

    expect(markup).toContain("No webhooks yet");
    expect(markup).toContain("Add one with Add webhook, above");
    expect(markup).not.toContain("<button");

    const reader = await html(<WebhooksList webhooks={[]} canCreate={false} now={clock.now} />);
    expect(reader).toContain('<code class="cl-word">create:webhooks</code>');
  });

  it("hands out the secret once, with the address, when a webhook is added or its secret rotated", async () => {
    const issued = { webhookId: ID, name: "SIEM export", url: SIEM.url, secret: "whsec_bm90LWEtcmVhbC1zZWNyZXQ=" };

    const added = await html(<WebhookSecretDialog issued={issued} added onDone={() => {}} />);
    expect(added).toContain("SIEM export added");
    expect(added).toContain("Copy the signing secret now");
    expect(added).toContain("webhook-signature");
    expect(added).toContain(SIEM.url);
    expect(added).toContain("I have stored it somewhere safe");

    const rotated = await html(<WebhookSecretDialog issued={issued} onDone={() => {}} />);
    expect(rotated).toContain("New signing secret for SIEM export");
    expect(rotated).toContain("For the next 24 hours every delivery is signed with this secret and the previous one");
  });
});

describe("the event picker", () => {
  it("chooses every event with a switch, or the types ticked, grouped as the audit log groups them", async () => {
    const every = await html(<EventPicker defaultValue={["*"]} />);
    expect(every).toContain('role="switch"');
    expect(every).toContain('name="all_events"');
    expect(every).toContain("checked");
    expect(every).not.toContain('name="events"');

    const some = await html(<EventPicker defaultValue={["user.created"]} />);
    expect(some).toContain("Configuration and security");
    expect(some).toContain('<legend class="cl-event-group">Users</legend>');
    expect(some).toContain('name="events" checked="" value="user.created"');
    expect(some).toContain('<span class="cl-sub cl-mono">user.created</span>');
    expect(some).not.toContain('value="webhook.tested"');
  });
});

describe("a webhook's page", () => {
  it("names it, its address, its state and what it hears, with More and the three tabs", async () => {
    const markup = await html(WebhookLayout({ params, children: null }));

    expect(markup).toContain('<span class="cl-head-kind">Webhook</span>');
    expect(markup).toContain('<h1 class="cl-head-title">SIEM export</h1>');
    expect(markup).toContain(SIEM.url);
    expect(markup).toContain("On");
    expect(markup).toContain('<span class="cl-badge">Every event</span>');
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain(">Settings<");
    expect(markup).toContain(`href="/webhooks/${ID}/deliveries"`);
    expect(markup).toContain(`href="/webhooks/${ID}/activity"`);
    expect(markup).not.toContain("cl-notice");
  });

  it("says, while deliveries fail, for how long, what the receiver answers and when Clavia switches it off", async () => {
    signedIn.api = { webhooks: { get: async () => FAILING, deliveries: async () => deliveries([RETRYING]) } };

    const markup = await html(WebhookLayout({ params, children: null }));

    expect(markup).toContain("Failing for 3 h");
    expect(markup).toContain("Deliveries have failed for 3 hours");
    expect(markup).toContain("The receiver answers 503. Events are kept and retried.");
    expect(markup).toContain("If nothing gets through by 19 December 2026, Clavia switches the webhook off.");
    expect(markup).toContain("See deliveries");
  });

  it("says Clavia switched it off after five days", async () => {
    signedIn.api = {
      webhooks: { get: async () => webhook({ is_enabled: false, disabled_reason: "failing" }) },
    };

    const markup = await html(WebhookLayout({ params, children: null }));

    expect(markup).toContain("Switched off by Clavia");
    expect(markup).toContain("Clavia switched this webhook off");
    expect(markup).toContain('role="alert"');
  });

  it("shows only Settings without read:audit_events, and nothing without read:webhooks", async () => {
    signedIn.scopes = ["read:webhooks"];
    const reader = await html(WebhookLayout({ params, children: null }));
    expect(reader).not.toContain("/deliveries");
    expect(reader).not.toContain("/activity");
    expect(reader).not.toContain('aria-haspopup="menu"');

    signedIn.scopes = [];
    expect(await html(WebhookLayout({ params, children: null }))).not.toContain("SIEM export");
  });
});

describe("a webhook's More menu", () => {
  const every = { test: true, update: true, remove: true };

  it("sends a test, rotates the secret, then switches off and deletes, below the line", () => {
    expect(webhookMenu(every, true)).toEqual([
      { label: "Send a test event", action: "test" },
      { label: "Rotate the signing secret…", action: "rotate" },
      { label: "Switch off…", action: "switch-off", danger: true },
      { label: "Delete webhook…", action: "delete", danger: true },
    ]);
  });

  it("says why a webhook switched off cannot be tested, and offers to switch it on", () => {
    expect(webhookMenu(every, false)).toEqual([
      { label: "Send a test event", action: "test", disabledReason: "Switched off: switch it on first." },
      { label: "Rotate the signing secret…", action: "rotate" },
      { label: "Switch on…", action: "switch-on" },
      { label: "Delete webhook…", action: "delete", danger: true },
    ]);
  });

  it("offers only what the operator's scopes allow", () => {
    expect(webhookMenu({ test: false, update: false, remove: true }, true).map((item) => item.label)).toEqual([
      "Delete webhook…",
    ]);
    expect(webhookMenu({ test: false, update: false, remove: false }, true)).toEqual([]);
  });
});

describe("a webhook's confirmations", () => {
  const subject = { name: "SIEM export", url: SIEM.url };
  const dialog = (content: Omit<Parameters<typeof ConsequenceDialog>[0], "open" | "onConfirm" | "onCancel">) =>
    html(<ConsequenceDialog {...content} open onConfirm={() => {}} onCancel={() => {}} />);

  it("rotating says both secrets sign for 24 hours", async () => {
    const markup = await dialog(rotateDialog(subject));

    expect(markup).toContain("Rotate the signing secret of SIEM export?");
    expect(markup).toContain("For 24 hours every event is signed with the old and the new secret.");
    expect(markup).toContain("Nothing at once: for 24 hours each event is signed with both secrets.");
    expect(markup).toContain("Rotate the secret");
  });

  it("switching off says the pending deliveries are abandoned, and what is kept", async () => {
    const markup = await dialog(switchOffDialog(subject));

    expect(markup).toContain("Switch off SIEM export?");
    expect(markup).toContain("Deliveries to siem.acme.example. Pending deliveries are abandoned.");
    expect(markup).toContain("The webhook, its secret and its settings.");
  });

  it("switching on is contained", async () => {
    const markup = await dialog(switchOnDialog(subject));

    expect(markup).toContain("Switch on SIEM export?");
    expect(markup).not.toContain("Stops working");
  });

  it("deleting cannot be undone and asks for the name", async () => {
    const content = deleteDialog(subject);
    const markup = await dialog(content);

    expect(content.confirmWord).toBe("SIEM export");
    expect(markup).toContain('class="cl-chip cl-chip-irreversible"');
    expect(markup).toContain('Type <span class="cl-word">SIEM export</span> to confirm');
    expect(markup).toContain("Every delivery to siem.acme.example, and its log.");
    expect(markup).toContain("The audit log itself.");
    expect(markup).toContain("Delete webhook");
  });
});

describe("a webhook's Settings", () => {
  it("edits the address, the description and the events, saved with the card's button", async () => {
    const markup = await html(SettingsPage({ params }));

    expect(markup).toContain('<h2 class="cl-card-title">Settings</h2>');
    expect(markup).toContain("needs read:audit_events as well");
    expect(markup).toContain(`value="${SIEM.url}"`);
    expect(markup).toContain('value="SIEM export"');
    expect(markup).toContain("Every event");
    expect(markup).toContain("Save settings");
    expect(markup).not.toContain("Two secrets sign");
  });

  it("says until when two secrets sign after a rotation", async () => {
    signedIn.api = { webhooks: { get: async () => webhook({ previous_secret_until: "2026-12-15T09:00:00Z" }) } };

    const markup = await html(SettingsPage({ params }));

    expect(markup).toContain("Two secrets sign every delivery");
    expect(markup).toContain("until 15 December 2026");
  });

  it("is read only without update:webhooks, and keeps the address and events without read:audit_events", async () => {
    const reader = await html(<WebhookSettingsForm webhook={SIEM} editable={false} retarget />);
    expect(reader).toContain('<code class="cl-word">update:webhooks</code>');
    expect(reader).not.toContain("Save settings");
    expect(reader).toContain('<fieldset class="cl-fieldset" disabled=""');

    const describer = await html(<WebhookSettingsForm webhook={SIEM} editable retarget={false} />);
    expect(describer).toContain("The address and the events are read only");
    expect(describer).toMatch(/<input class="cl-input cl-input-mono"[^>]* disabled=""[^>]* name="url"/);
    expect(describer).toContain("Save settings");
  });
});

describe("a webhook's Deliveries", () => {
  it("lists what was sent: the event, its state, attempts, the last answer and when", async () => {
    const markup = await html(<DeliveriesList webhookId={ID} deliveries={deliveries([RETRYING, delivery({})], 214)} />);

    expect(markup).toContain('<span class="cl-mono">client.secret_rotated</span>');
    expect(markup).toContain("Retrying");
    expect(markup).toContain("Delivered");
    expect(markup).toContain('<span class="cl-mono">503</span>');
    expect(markup).toContain("after 212 ms");
    expect(markup).toContain("next ");
    expect(markup).toContain("1–25 of 214");
  });

  it("says why an attempt got no status code, and that nothing was sent yet", async () => {
    const markup = await html(
      <DeliveriesList
        webhookId={ID}
        deliveries={deliveries([
          delivery({ status: "abandoned", attempts: 8, last_status_code: null, last_failure: "connection" }),
        ])}
      />,
    );
    expect(markup).toContain("Abandoned");
    expect(markup).toContain("No answer within ten seconds");

    const none = await html(<DeliveriesList webhookId={ID} deliveries={deliveries([])} />);
    expect(none).toContain("Nothing sent yet");
    expect(none).toContain("Send a test event from More");
  });

  it("is a card naming the host, and restricted without read:audit_events", async () => {
    const markup = await html(DeliveriesPage({ params, searchParams: Promise.resolve({}) }));
    expect(markup).toContain("What was sent to siem.acme.example, newest first.");

    signedIn.scopes = ["read:webhooks"];
    expect(await html(DeliveriesPage({ params, searchParams: Promise.resolve({}) }))).toContain("read:audit_events");
  });
});

describe("a webhook's Activity", () => {
  const event = (type: string, details: AuditEvent["details"] = {}) => ({ type, details }) as AuditEvent;

  it("lists the changes to it, who made them, and opens the audit log on it", async () => {
    signedIn.api = {
      webhooks: { get: async () => SIEM },
      auditEvents: {
        list: async () => ({
          items: [
            {
              id: "0198f7a1-0000-7000-8000-000000000001",
              type: "webhook.created",
              occurred_at: "2026-08-14T09:00:00Z",
              outcome: "success",
              actor: {
                kind: "person",
                user_id: "4a7c0e2b-0000-4000-8000-000000000001",
                client_id: "dashboard",
                provisioning_token_id: null,
              },
              target: { type: "webhook", id: ID },
              details: { host: "siem.acme.example", events: ["*"] },
              client_address: null,
              user_agent: null,
            },
          ],
          total: 1,
          page: 1,
          per_page: 25,
        }),
      },
    };

    const markup = await html(ActivityPage({ params }));

    expect(markup).toContain("Changes to this webhook, newest first.");
    expect(markup).toContain(`href="/audit?target_type=webhook&amp;target_id=${ID}"`);
    expect(markup).toContain("ada@acme.example");
    expect(markup).toContain("Added the webhook posting to siem.acme.example, for every event");
  });

  it("says what each of its events did", () => {
    expect(whatHappened(event("webhook.created", { host: "h.example", events: ["user.created"] }))).toBe(
      "Added the webhook posting to h.example, for User created",
    );
    expect(whatHappened(event("webhook.updated", { fields: ["url", "events"] }))).toBe(
      "Changed its address and events",
    );
    expect(whatHappened(event("webhook.updated", { fields: ["is_enabled"] }))).toBe("Switched on or off");
    expect(whatHappened(event("webhook.secret_rotated"))).toBe("Rotated the signing secret: both signed for 24 hours");
    expect(whatHappened(event("webhook.tested"))).toBe("Sent a test event");
    // An operator switching it on, since Clavia 0.15 its own event (#236).
    expect(whatHappened(event("webhook.enabled"))).toBe("Switched on");
    expect(whatHappened(event("webhook.disabled", { reason: "failing", days: 5 }))).toBe(
      "Switched off by Clavia: every delivery failed for 5 days",
    );
    expect(whatHappened(event("webhook.disabled", { reason: "failing" }))).toBe(
      "Switched off by Clavia: every delivery kept failing",
    );
    // An operator's switch-off, since Clavia #448: theirs, never told as Clavia's (#235).
    expect(whatHappened(event("webhook.disabled", { reason: "operator" }))).toBe("Switched off");
    expect(whatHappened(event("webhook.disabled"))).toBe("Switched off");
    expect(whatHappened(event("webhook.deleted", { host: "h.example" }))).toBe("Deleted; it posted to h.example");
  });
});
