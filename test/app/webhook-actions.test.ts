import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { WebhooksApi } from "@/core/management/management-api";
import type { Webhook, WebhookWithSecret } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0, redirected: [] as string[] }));
const context = vi.hoisted(() => ({ webhooks: {} as Partial<WebhooksApi> }));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    navigation.redirected.push(to);
  },
  unstable_rethrow: () => {},
}));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: ["read:webhooks", "create:webhooks", "update:webhooks", "delete:webhooks", "read:audit_events"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { createWebhook, deleteWebhook, rotateWebhookSecret, setWebhookEnabled, testWebhook, updateWebhook } =
  await import("@/app/(console)/webhooks/actions");

const IDLE = { status: "idle" } as const;
const ID = "6b0e5c9a-2f4d-4a1e-9b3c-7d8e9f0a1b2c";

const WEBHOOK: Webhook = {
  id: ID,
  url: "https://siem.acme.example/ingest/clavia",
  description: "SIEM export",
  events: ["*"],
  is_enabled: true,
  disabled_reason: null,
  disabled_at: null,
  failing_since: null,
  previous_secret_until: null,
  created_at: "2026-12-14T09:00:00Z",
  updated_at: "2026-12-14T09:00:00Z",
};
const WITH_SECRET: WebhookWithSecret = { ...WEBHOOK, secret: "whsec_bm90LWEtcmVhbC1zZWNyZXQtanVzdC1hbi1leGFtcGxlISE=" };

function form(values: Record<string, string | string[]>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) {
    for (const one of Array.isArray(value) ? value : [value]) data.append(name, one);
  }

  return data;
}

beforeEach(() => {
  navigation.refreshed = 0;
  navigation.redirected = [];
  context.webhooks = {};
});

describe("adding a webhook", () => {
  it("sends the address, the description and the events, and hands the secret to the dialog once", async () => {
    const create = vi.fn(async () => WITH_SECRET);
    context.webhooks = { create };

    const state = await createWebhook(
      IDLE,
      form({ url: " https://siem.acme.example/ingest/clavia ", description: "SIEM export", events: ["user.created"] }),
    );

    expect(create).toHaveBeenCalledWith({
      url: "https://siem.acme.example/ingest/clavia",
      description: "SIEM export",
      events: ["user.created"],
    });
    expect(state).toMatchObject({
      status: "success",
      message: "SIEM export added.",
      issued: { webhookId: ID, name: "SIEM export", url: WEBHOOK.url, secret: WITH_SECRET.secret },
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("subscribes to every event when the switch is on", async () => {
    const create = vi.fn(async () => WITH_SECRET);
    context.webhooks = { create };

    await createWebhook(IDLE, form({ url: WEBHOOK.url, description: "", all_events: "on", events: ["user.created"] }));

    expect(create).toHaveBeenCalledWith({ url: WEBHOOK.url, description: "", events: ["*"] });
  });

  it("refuses an address that is not https, no events, or one not offered, before Clavia sees it", async () => {
    const create = vi.fn(async () => WITH_SECRET);
    context.webhooks = { create };

    const insecure = await createWebhook(IDLE, form({ url: "http://siem.acme.example/hook", all_events: "on" }));
    const none = await createWebhook(IDLE, form({ url: WEBHOOK.url }));
    const tested = await createWebhook(IDLE, form({ url: WEBHOOK.url, events: ["webhook.tested"] }));

    expect(insecure).toMatchObject({ status: "error", fields: { url: "It must start with https://." } });
    expect(none).toMatchObject({
      status: "error",
      fields: { events: "Pick at least one event, or choose every event." },
    });
    expect(tested).toMatchObject({ status: "error", fields: { events: "Pick events from the list." } });
    expect(create).not.toHaveBeenCalled();
  });

  it("says a twenty-first is refused, and what to do", async () => {
    context.webhooks = {
      create: async () => {
        throw new ManagementError("conflict", "Conflict.");
      },
    };

    const state = await createWebhook(IDLE, form({ url: WEBHOOK.url, all_events: "on" }));

    expect(state).toMatchObject({
      status: "error",
      message: "Clavia keeps 20 webhooks at most. Delete one you no longer use, then add this one.",
    });
    expect(state).not.toHaveProperty("issued");
  });
});

describe("saving a webhook's settings", () => {
  it("sends the address and the events with read:audit_events", async () => {
    const update = vi.fn(async () => WEBHOOK);
    context.webhooks = { update };

    const state = await updateWebhook(
      ID,
      true,
      IDLE,
      form({ url: WEBHOOK.url, description: " SIEM ", events: ["user.created", "user.deleted"] }),
    );

    expect(update).toHaveBeenCalledWith(ID, {
      url: WEBHOOK.url,
      description: "SIEM",
      events: ["user.created", "user.deleted"],
    });
    expect(state).toMatchObject({ status: "success", message: "Webhook saved." });
  });

  it("sends the description alone when the operator may not change the address or the events", async () => {
    const update = vi.fn(async () => WEBHOOK);
    context.webhooks = { update };

    await updateWebhook(ID, false, IDLE, form({ description: "SIEM" }));

    expect(update).toHaveBeenCalledWith(ID, { description: "SIEM" });
  });
});

describe("a webhook's More menu", () => {
  it("switches it off and on", async () => {
    const update = vi.fn(async () => WEBHOOK);
    context.webhooks = { update };

    const off = await setWebhookEnabled(ID, false);
    const on = await setWebhookEnabled(ID, true);

    expect(update).toHaveBeenNthCalledWith(1, ID, { is_enabled: false });
    expect(update).toHaveBeenNthCalledWith(2, ID, { is_enabled: true });
    expect(off).toMatchObject({ status: "success", message: "Webhook switched off. Nothing is sent to it." });
    expect(on).toMatchObject({ status: "success", message: "Webhook switched on." });
  });

  it("rotates the secret, handing the new one to the dialog once", async () => {
    context.webhooks = { rotateSecret: async () => WITH_SECRET };

    const state = await rotateWebhookSecret(ID);

    expect(state).toMatchObject({
      status: "success",
      message: "Secret rotated. The previous one signs beside it for 24 hours.",
      issued: { secret: WITH_SECRET.secret, name: "SIEM export" },
    });
  });

  it("sends a test event, and says a webhook switched off must be switched on first", async () => {
    const test = vi.fn(async () => {});
    context.webhooks = { test };

    expect(await testWebhook(ID)).toMatchObject({
      status: "success",
      message: "Test event queued. It is sent within the minute: see the deliveries.",
    });
    expect(test).toHaveBeenCalledWith(ID);

    context.webhooks = {
      test: async () => {
        throw new ManagementError("conflict", "Conflict.");
      },
    };
    expect(await testWebhook(ID)).toMatchObject({
      status: "error",
      message: "This webhook is switched off. Switch it on, then send a test event.",
    });
  });

  it("deletes it, then goes back to the list", async () => {
    const remove = vi.fn(async () => {});
    context.webhooks = { delete: remove };

    await deleteWebhook(ID);

    expect(remove).toHaveBeenCalledWith(ID);
    expect(navigation.redirected).toEqual(["/webhooks"]);
  });
});
