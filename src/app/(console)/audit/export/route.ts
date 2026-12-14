import { type NextRequest, NextResponse } from "next/server";

import { auditCsvHeader, auditCsvRow, MAX_EXPORTED_EVENTS } from "@/components/audit/csv";
import type { AuditEvent, Page } from "@/core/management/schemas";
import type { AuditQuery } from "@/core/management/management-api";
import { load } from "@/server/load";
import { signedIn } from "@/server/operator";

import { FILTERS, queryFrom, type Search } from "../query";

/** Clavia's largest page: the fewest round trips for a log that can be long. */
const PAGE_SIZE = 100;
const BOM = "﻿";

function refusal(status: number, message: string): Response {
  return new NextResponse(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

/**
 * The audit log as a CSV file, with the filters of the page it was asked from: what the operator sees filtered, every
 * page of it, not the page on screen. It is streamed: a page of events is read from Clavia, written, and only then the
 * next is read, so neither the server nor the browser ever holds the file. Events are cut off at the moment the export
 * began, so new ones do not shift the pages under it.
 *
 * It is bounded: a filter matching more than {@link MAX_EXPORTED_EVENTS} events is refused before anything is
 * written, so one click cannot keep the server reading Clavia's whole log a hundred events at a time. The page says so
 * before the operator clicks, and the period or the filters narrow it.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const { api, operator } = await signedIn();
  if (!operator.can("read:audit_events")) {
    return refusal(403, "Your roles do not grant read:audit_events, which the export needs.");
  }
  const search: Search = {};
  for (const key of FILTERS) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null) {
      search[key] = value;
    }
  }
  const started = new Date();
  const filters: AuditQuery = { ...queryFrom(search, started.getTime()), perPage: PAGE_SIZE, until: started };
  const read = (page: number): Promise<Page<AuditEvent>> => api.auditEvents.list({ ...filters, page });

  const first = await load(read(1));
  if (first.total > MAX_EXPORTED_EVENTS) {
    return refusal(
      422,
      `These filters match ${first.total.toLocaleString("en")} events; an export holds at most ` +
        `${MAX_EXPORTED_EVENTS.toLocaleString("en")}. Choose a shorter period or narrow the filters.`,
    );
  }
  const encoder = new TextEncoder();
  let page = first;
  let sent = 0;

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(BOM + auditCsvHeader()));
    },
    async pull(controller) {
      try {
        if (page.items.length === 0 || sent >= first.total) {
          controller.close();

          return;
        }
        // Never more than was counted at the start, even if Clavia's pages were to say otherwise.
        const rows = page.items.slice(0, first.total - sent);
        controller.enqueue(encoder.encode(rows.map(auditCsvRow).join("")));
        sent += rows.length;
        if (sent >= first.total) {
          controller.close();

          return;
        }
        page = await read(page.page + 1);
      } catch (error) {
        controller.error(error);
      }
    },
  });

  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-log-${started.toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
