import { describe, expect, it } from "vitest";

import {
  deliveryState,
  failingNotice,
  secondSecretUntil,
  shortSpan,
  switchOffAt,
  webhookHost,
  webhookName,
  webhookState,
  webhookStateWord,
} from "@/core/webhooks";

const NOW = Date.parse("2026-12-14T12:00:00Z");
const HOUR = 3600 * 1000;
const ON = { is_enabled: true, disabled_reason: null, failing_since: null } as const;
const date = (at: Date) => at.toISOString().slice(0, 10);

describe("a webhook's name", () => {
  it("is its description, or the host it posts to", () => {
    expect(webhookName({ description: "SIEM export", url: "https://siem.acme.example/ingest" })).toBe("SIEM export");
    expect(webhookName({ description: "  ", url: "https://siem.acme.example/ingest?token=x" })).toBe(
      "siem.acme.example",
    );
    expect(webhookHost("not a url")).toBe("not a url");
  });
});

describe("a webhook's state", () => {
  it("is on, failing for how long, off, or switched off by Clavia", () => {
    expect(webhookState(ON, NOW)).toEqual({ state: "in-place", label: "On" });
    expect(webhookState({ ...ON, failing_since: new Date(NOW - 3 * HOUR).toISOString() }, NOW)).toEqual({
      state: "attention",
      label: "Failing for 3 h",
    });
    expect(webhookState({ is_enabled: false, disabled_reason: "operator", failing_since: null }, NOW)).toEqual({
      state: "recommended",
      label: "Off",
    });
    expect(webhookState({ is_enabled: false, disabled_reason: "failing", failing_since: null }, NOW)).toEqual({
      state: "attention",
      label: "Switched off by Clavia",
    });
  });

  it("says for how long an operator switched it off, where Clavia says (issue 253)", () => {
    const off = { is_enabled: false, disabled_reason: "operator", failing_since: null } as const;

    expect(webhookState({ ...off, disabled_at: new Date(NOW - 50 * HOUR).toISOString() }, NOW).label).toBe(
      "Off for 2 days",
    );
    // Not known, or a Clavia before 0.15 that does not say: the one word.
    expect(webhookState({ ...off, disabled_at: null }, NOW).label).toBe("Off");
    expect(webhookState(off, NOW).label).toBe("Off");
  });

  it("is one word in a list", () => {
    expect(webhookStateWord(ON)).toBe("On");
    expect(webhookStateWord({ ...ON, failing_since: "2026-12-14T09:00:00Z" })).toBe("Failing");
    expect(webhookStateWord({ is_enabled: false, disabled_reason: "operator", failing_since: null })).toBe("Off");
  });

  it("says how long in a few characters", () => {
    expect(shortSpan(30_000)).toBe("under a minute");
    expect(shortSpan(12 * 60_000)).toBe("12 min");
    expect(shortSpan(26 * HOUR)).toBe("1 day");
    expect(shortSpan(50 * HOUR)).toBe("2 days");
  });
});

describe("a failing webhook", () => {
  const failing = { ...ON, failing_since: "2026-12-13T06:40:00Z" };

  it("is switched off five days after its first failure", () => {
    expect(switchOffAt(failing.failing_since).toISOString()).toBe("2026-12-18T06:40:00.000Z");
  });

  it("says for how long, what the receiver answers, and when Clavia switches it off", () => {
    expect(failingNotice(failing, { last_status_code: 503, last_failure: "status" }, NOW, date)).toEqual({
      tone: "attention",
      title: "Deliveries have failed for 1 day",
      body: "The receiver answers 503. Events are kept and retried. If nothing gets through by 2026-12-18, Clavia switches the webhook off.",
    });
    expect(failingNotice(failing, { last_status_code: null, last_failure: "connection" }, NOW, date)?.body).toMatch(
      /^No answer within ten seconds\. Events are kept/,
    );
    expect(failingNotice(failing, null, NOW, date)?.body).toMatch(/^Events are kept and retried\./);
  });

  it("says Clavia switched it off, and nothing for one on and well, or off by choice", () => {
    expect(
      failingNotice({ is_enabled: false, disabled_reason: "failing", failing_since: null }, null, NOW, date),
    ).toMatchObject({ tone: "danger", title: "Clavia switched this webhook off" });
    expect(failingNotice(ON, null, NOW, date)).toBeNull();
    expect(
      failingNotice({ is_enabled: false, disabled_reason: "operator", failing_since: null }, null, NOW, date),
    ).toBeNull();
  });

  it("says when Clavia switched it off, where Clavia says (#236)", () => {
    const off = { is_enabled: false, disabled_reason: "failing", failing_since: null } as const;

    expect(failingNotice({ ...off, disabled_at: "2026-12-13T08:00:00Z" }, null, NOW, date)?.title).toBe(
      "Clavia switched this webhook off on 2026-12-13",
    );
    // Not known (switched off before Clavia kept it), or a Clavia before 0.15 that does not say: no date.
    expect(failingNotice({ ...off, disabled_at: null }, null, NOW, date)?.title).toBe(
      "Clavia switched this webhook off",
    );
    expect(failingNotice(off, null, NOW, date)?.title).toBe("Clavia switched this webhook off");
  });
});

describe("a rotated secret", () => {
  it("signs beside the new one until its time, then no more", () => {
    expect(secondSecretUntil({ previous_secret_until: "2026-12-15T09:00:00Z" }, NOW)?.toISOString()).toBe(
      "2026-12-15T09:00:00.000Z",
    );
    expect(secondSecretUntil({ previous_secret_until: "2026-12-14T09:00:00Z" }, NOW)).toBeNull();
    expect(secondSecretUntil({ previous_secret_until: null }, NOW)).toBeNull();
  });
});

describe("a delivery's state", () => {
  it("is queued, retrying, delivered or abandoned", () => {
    expect(deliveryState({ status: "pending", attempts: 0 })).toEqual({ state: "recommended", label: "Queued" });
    expect(deliveryState({ status: "pending", attempts: 4 })).toEqual({ state: "attention", label: "Retrying" });
    expect(deliveryState({ status: "succeeded", attempts: 1 })).toEqual({ state: "in-place", label: "Delivered" });
    expect(deliveryState({ status: "abandoned", attempts: 8 })).toEqual({ state: "irreversible", label: "Abandoned" });
  });
});
