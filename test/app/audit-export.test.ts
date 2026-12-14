import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AUDIT_CSV_COLUMNS, MAX_EXPORTED_EVENTS } from "@/components/audit/csv";
import type { AuditQuery } from "@/core/management/management-api";
import type { AuditEvent, ManagementScope, Page } from "@/core/management/schemas";

const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ load: <T>(read: Promise<T>) => read }));

const { GET } = await import("@/app/(console)/audit/export/route");

function event(index: number): AuditEvent {
  return {
    id: `0198f7a1-0000-7000-8000-${String(index).padStart(12, "0")}`,
    type: "token.issued",
    occurred_at: "2026-12-14T09:12:30Z",
    outcome: "success",
    actor: { kind: "application", user_id: null, client_id: "acme_reports", provisioning_token_id: null },
    target: { type: "client", id: "acme_reports" },
    details: { grant_type: "client_credentials" },
    client_address: null,
    user_agent: null,
  };
}

/** Clavia's log of `total` events, a hundred a page, recording what it was asked. */
function log(total: number) {
  const asked: AuditQuery[] = [];
  signedIn.api = {
    auditEvents: {
      list: async (query: AuditQuery): Promise<Page<AuditEvent>> => {
        asked.push(query);
        const page = query.page ?? 1;
        const from = (page - 1) * 100;
        const items = Array.from({ length: Math.max(0, Math.min(100, total - from)) }, (_, i) => event(from + i));

        return { items, total, page, per_page: 100 };
      },
    },
  };

  return asked;
}

const request = (query: string) => new NextRequest(`https://management.clavia.test/dashboard/audit/export${query}`);

beforeEach(() => {
  signedIn.scopes = ["read:audit_events"];
});

describe("the audit log's CSV export", () => {
  it("holds every event the filters match, read a hundred at a time up to the moment it began", async () => {
    const asked = log(250);

    const response = await GET(request("?event=tokens&period=7d&target_type=webhook&target_id=w1&page=3"));
    const bytes = new Uint8Array(await response.arrayBuffer());
    const body = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toMatch(
      /^attachment; filename="audit-log-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    expect(body.split("\r\n")[0]).toBe(`﻿${AUDIT_CSV_COLUMNS.join(",")}`);
    expect(body.split("\r\n").filter((line) => line !== "")).toHaveLength(251);
    expect(asked.map((query) => query.page)).toEqual([1, 2, 3]);
    expect(asked[0]).toMatchObject({ perPage: 100, types: ["token.issued"], target: { type: "webhook", id: "w1" } });
    expect(asked[0]?.since).toBeInstanceOf(Date);
    expect(asked[0]?.until).toBeInstanceOf(Date);
  });

  it(`refuses, before writing anything, a filter matching more than ${MAX_EXPORTED_EVENTS} events`, async () => {
    const asked = log(MAX_EXPORTED_EVENTS + 1);

    const response = await GET(request(""));

    expect(response.status).toBe(422);
    expect(await response.text()).toBe(
      "These filters match 10,001 events; an export holds at most 10,000. Choose a shorter period or narrow the filters.",
    );
    expect(asked).toHaveLength(1);
  });

  it("exports exactly the limit", async () => {
    log(MAX_EXPORTED_EVENTS);

    const body = await (await GET(request(""))).text();

    expect(body.split("\r\n").filter((line) => line !== "")).toHaveLength(MAX_EXPORTED_EVENTS + 1);
  });

  it("is refused without read:audit_events", async () => {
    signedIn.scopes = [];
    log(1);

    const response = await GET(request(""));

    expect(response.status).toBe(403);
    expect(await response.text()).toContain("read:audit_events");
  });
});
