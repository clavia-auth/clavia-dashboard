import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { whatHappened as whatHappenedToApplication } from "@/app/(console)/applications/[clientId]/activity/what-happened";
import { eventMark, whatHappened } from "@/app/(console)/users/[userId]/activity/what-happened";
import { AuditLogTable } from "@/components/audit/audit-log";
import {
  ALL_EVENT_TYPES,
  describeEvent,
  isEventType,
  OTHER_EVENTS,
  targetHref,
  targetLabel,
} from "@/components/audit/describe";
import { NO_NAMES } from "@/components/audit/names";
import { auditRow } from "@/components/audit/rows";
import { eventsSummary } from "@/components/webhooks/events";
import type { AuditEvent } from "@/core/management/schemas";

function rendered(event: AuditEvent): string {
  return renderToStaticMarkup(<AuditLogTable rows={[auditRow(event, NO_NAMES)]} caption="Events" />);
}

/** An event as a newer Clavia may send it: its type, and its target's, are ones the contract does not name. */
function eventOf(type: string, target: { type: string; id: string } | null = null): AuditEvent {
  return {
    id: "0198f7a1-0000-7000-8000-000000000001",
    type,
    occurred_at: "2026-12-14T10:00:00Z",
    outcome: "success",
    actor: { kind: "system", user_id: null, client_id: null, provisioning_token_id: null },
    target,
    details: {},
    client_address: null,
    user_agent: null,
  } as unknown as AuditEvent;
}

describe("an event type the dashboard does not know", () => {
  it("is shown under its own name, in no group, with a neutral tone", () => {
    expect(isEventType("vault.sealed")).toBe(false);
    expect(describeEvent("vault.sealed")).toEqual({ label: "vault.sealed", group: OTHER_EVENTS, tone: "neutral" });
  });

  it("is not taken for a known one through the prototype", () => {
    expect(isEventType("toString")).toBe(false);
    expect(describeEvent("constructor").label).toBe("constructor");
  });

  it("is listed by the audit log without breaking it", () => {
    const html = rendered(eventOf("vault.sealed", { type: "vault", id: "v1" }));

    expect(html).toContain("vault.sealed");
    expect(html).toContain("vault");
    expect(html).not.toContain("undefined");
  });

  it("is shown by a user's and an application's Activity tab", () => {
    expect(eventMark(eventOf("vault.sealed"))).toEqual({ kind: "fact", label: "vault.sealed" });
    expect(whatHappened(eventOf("vault.sealed"), { users: {}, clients: {}, roles: {} })).toBe("vault.sealed");
    expect(whatHappenedToApplication(eventOf("vault.sealed"), { users: {}, clients: {} })).toBe("vault.sealed");
  });

  it("is named by its own name where a webhook hears only it", () => {
    expect(eventsSummary(["vault.sealed"])).toBe("vault.sealed");
  });
});

describe("a target the dashboard does not know", () => {
  it("is named by its kind, and links nowhere", () => {
    expect(targetLabel("vault")).toBe("vault");
    expect(targetHref("vault", "v1")).toBeNull();
  });

  it("still links where it has a page", () => {
    expect(targetLabel("client")).toBe("Application");
    expect(targetHref("client", "a b")).toBe("/applications/a%20b");
  });
});

describe("an encryption key's events", () => {
  it("have their own words, in their own group", () => {
    expect(describeEvent("encryption_key.created")).toEqual({
      label: "Encryption key created",
      group: "Encryption keys",
      tone: "positive",
    });
    expect(describeEvent("encryption_key.rotated")).toMatchObject({ label: "Encryption key rotated" });
    expect(ALL_EVENT_TYPES).toContain("encryption_key.rotated");
  });

  it("name their target, and link to the list it is a row of", () => {
    const html = rendered(eventOf("encryption_key.rotated", { type: "encryption_key", id: "kid-1" }));

    expect(html).toContain("Encryption key rotated");
    expect(html).toContain("Encryption key ");
    expect(targetHref("encryption_key", "kid-1")).toBe("/keys/encryption");
  });
});

describe("a webhook switched on (#236)", () => {
  it("has its own words, among the webhooks' events", () => {
    expect(describeEvent("webhook.enabled")).toEqual({
      label: "Webhook switched on",
      group: "Webhooks",
      tone: "positive",
    });
    expect(ALL_EVENT_TYPES).toContain("webhook.enabled");
  });
});
