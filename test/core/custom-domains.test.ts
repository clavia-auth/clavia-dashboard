import { describe, expect, it } from "vitest";

import {
  customDomainNotice,
  customDomainState,
  customDomainStateWord,
  DOMAIN_NAME,
  lapsesAt,
  recordsToPublish,
} from "@/core/custom-domains";
import type { CustomDomain } from "@/core/management/schemas";

const NOW = Date.parse("2026-12-17T12:00:00Z");
const day = (n: number) => new Date(NOW - n * 24 * 3600 * 1000).toISOString();
const date = (at: Date) => at.toISOString().slice(0, 10);

const DOMAIN: CustomDomain = {
  id: "6b1f9d2e-4c3a-4e8b-9a7d-2f5e8c1b0a93",
  domain: "login.acme-reports.example",
  status: "pending",
  issuer: "https://login.acme-reports.example",
  verification: {
    type: "TXT",
    name: "_clavia-challenge.login.acme-reports.example",
    value: "clavia-domain-verification=Hq7Lr2Vx9Kc4Np8Zt3Wd6Fm1Bs5Gy0Ja",
  },
  cname_target: "edge.example.com",
  created_at: day(3),
  verified_at: null,
  failing_since: null,
  lapsed_at: null,
};
const VERIFIED: CustomDomain = { ...DOMAIN, status: "verified", verified_at: day(2) };

describe("a custom domain's state", () => {
  it("is pending, to do and nothing wrong, until its record is found", () => {
    expect(customDomainState(DOMAIN, NOW)).toEqual({ state: "recommended", label: "Pending" });
    expect(customDomainStateWord(DOMAIN)).toBe("Pending");
  });

  it("is in place once verified", () => {
    expect(customDomainState(VERIFIED, NOW)).toEqual({ state: "in-place", label: "Verified" });
    expect(customDomainStateWord(VERIFIED)).toBe("Verified");
  });

  it("needs attention, saying for how long, while a verified domain's record is missing", () => {
    const failing = { ...VERIFIED, failing_since: day(2) };

    expect(customDomainState(failing, NOW)).toEqual({ state: "attention", label: "Record missing for 2 days" });
    expect(customDomainStateWord(failing)).toBe("Record missing");
  });

  it("needs attention once lapsed", () => {
    const lapsed = { ...VERIFIED, status: "lapsed" as const, failing_since: day(8), lapsed_at: day(1) };

    expect(customDomainState(lapsed, NOW)).toEqual({ state: "attention", label: "Lapsed" });
    expect(customDomainStateWord(lapsed)).toBe("Lapsed");
  });
});

describe("a custom domain's notice", () => {
  it("tells a pending domain what to do", () => {
    expect(customDomainNotice(DOMAIN, NOW, date)).toMatchObject({ tone: "info", title: "Not serving yet" });
  });

  it("says nothing of a verified domain whose record is found", () => {
    expect(customDomainNotice(VERIFIED, NOW, date)).toBeNull();
  });

  it("dates when a domain whose record is missing stops serving: seven days after it went missing", () => {
    const failing = { ...VERIFIED, failing_since: day(2) };
    const notice = customDomainNotice(failing, NOW, date);

    expect(lapsesAt(day(2)).toISOString()).toBe("2026-12-22T12:00:00.000Z");
    expect(notice).toMatchObject({ tone: "attention", title: "Its TXT record has been missing for 2 days" });
    expect(notice?.body).toContain("still missing on 2026-12-22");
  });

  it("says when a lapsed domain stopped, and how to bring it back", () => {
    const lapsed = { ...VERIFIED, status: "lapsed" as const, lapsed_at: day(1) };
    const notice = customDomainNotice(lapsed, NOW, date);

    expect(notice).toMatchObject({ tone: "danger", title: "This domain lapsed on 2026-12-16" });
    expect(notice?.body).toContain("Publish the record again");
  });
});

describe("the records to publish", () => {
  it("are the TXT record that proves it, then the CNAME to the server's edge", () => {
    expect(recordsToPublish(DOMAIN).map(({ type, name, value }) => ({ type, name, value }))).toEqual([
      { type: "TXT", name: DOMAIN.verification.name, value: DOMAIN.verification.value },
      { type: "CNAME", name: "login.acme-reports.example", value: "edge.example.com" },
    ]);
  });

  it("leave the CNAME out when the server names no target", () => {
    expect(recordsToPublish({ ...DOMAIN, cname_target: null }).map((record) => record.type)).toEqual(["TXT"]);
  });
});

describe("a domain name", () => {
  it.each(["login.acme.example", "a.b", "xn--bcher-kva.example", "sign-in.eu.acme.example"])("takes %s", (name) => {
    expect(DOMAIN_NAME.test(name)).toBe(true);
  });

  it.each(["acme", "login.acme.example.", "-login.acme.example", "login.acme.123", "login_acme.example", "a..b"])(
    "refuses %s",
    (name) => {
      expect(DOMAIN_NAME.test(name)).toBe(false);
    },
  );
});
