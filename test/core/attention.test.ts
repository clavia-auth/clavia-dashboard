import { describe, expect, it } from "vitest";

import { remaining, signingKeyAttention, webhookAttention } from "@/core/attention";

const on = { is_enabled: true, disabled_reason: null, failing_since: null } as const;

describe("webhooks needing attention", () => {
  it("counts those failing, and those Clavia switched off for failing", () => {
    expect(
      webhookAttention([
        on,
        { ...on, failing_since: "2026-12-13T06:40:00Z" },
        { is_enabled: false, disabled_reason: "failing", failing_since: "2026-12-08T06:40:00Z" },
      ]),
    ).toEqual({ count: 2, label: "2 webhooks failing" });
  });

  it("leaves out one an operator switched off", () => {
    expect(webhookAttention([{ is_enabled: false, disabled_reason: "operator", failing_since: null }])).toBeNull();
  });

  it("says one in the singular", () => {
    expect(webhookAttention([{ ...on, failing_since: "2026-12-13T06:40:00Z" }])?.label).toBe("1 webhook failing");
  });

  it("is nothing when every one delivers", () => {
    expect(webhookAttention([on, on])).toBeNull();
    expect(webhookAttention([])).toBeNull();
  });
});

describe("signing keys needing attention", () => {
  it("flags an active key with no next one", () => {
    expect(signingKeyAttention([{ status: "active" }, { status: "retired" }])).toEqual({
      count: 1,
      label: "No next signing key",
    });
  });

  it("is nothing with a next key published", () => {
    expect(signingKeyAttention([{ status: "next" }, { status: "active" }])).toBeNull();
  });

  it("is nothing with no key at all: the Keys page says that", () => {
    expect(signingKeyAttention([])).toBeNull();
  });
});

describe("a session's time left", () => {
  const now = Date.UTC(2026, 11, 14, 9, 0);
  const minutes = (n: number) => now + n * 60_000;

  it("says hours and minutes", () => {
    expect(remaining(minutes(312), now)).toBe("5 h 12 min");
    expect(remaining(minutes(120), now)).toBe("2 h");
    expect(remaining(minutes(41), now)).toBe("41 min");
  });

  it("says under a minute, then nothing once past", () => {
    expect(remaining(now + 30_000, now)).toBe("under a minute");
    expect(remaining(now, now)).toBeNull();
    expect(remaining(minutes(-5), now)).toBeNull();
  });
});
