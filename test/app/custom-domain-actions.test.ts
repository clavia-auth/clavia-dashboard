import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { CustomDomainsApi } from "@/core/management/management-api";
import type { CustomDomain } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0, redirected: [] as string[] }));
const context = vi.hoisted(() => ({ customDomains: {} as Partial<CustomDomainsApi> }));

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
      scopes: ["read:custom_domains", "create:custom_domains", "delete:custom_domains"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { addCustomDomain, deleteCustomDomain, verifyCustomDomain } =
  await import("@/app/(console)/custom-domains/actions");

const IDLE = { status: "idle" } as const;
const ID = "6b1f9d2e-4c3a-4e8b-9a7d-2f5e8c1b0a93";
const DOMAIN: CustomDomain = {
  id: ID,
  domain: "login.acme-reports.example",
  status: "pending",
  issuer: "https://login.acme-reports.example",
  verification: {
    type: "TXT",
    name: "_clavia-challenge.login.acme-reports.example",
    value: "clavia-domain-verification=Hq7Lr2Vx9Kc4Np8Zt3Wd6Fm1Bs5Gy0Ja",
  },
  cname_target: "edge.example.com",
  created_at: "2026-12-17T10:00:00Z",
  verified_at: null,
  failing_since: null,
  lapsed_at: null,
};

const form = (domain: string) => {
  const data = new FormData();
  data.set("domain", domain);

  return data;
};

const conflict = (detail: string) => async () => {
  throw new ManagementError("conflict", detail);
};

beforeEach(() => {
  navigation.refreshed = 0;
  navigation.redirected = [];
  context.customDomains = {};
});

describe("adding a custom domain", () => {
  it("sends the host name in lower case, and leads to the domain's page, where its records are", async () => {
    const create = vi.fn(async () => DOMAIN);
    context.customDomains = { create };

    const state = await addCustomDomain(IDLE, form("  Login.Acme-Reports.Example "));

    expect(create).toHaveBeenCalledWith({ domain: "login.acme-reports.example" });
    expect(state).toMatchObject({ status: "success" });
    expect(navigation.redirected).toEqual([`/custom-domains/${ID}`]);
  });

  it.each([
    ["", "Enter the domain's host name."],
    ["https://login.acme.example", "Enter the host name alone, without https://."],
    ["login.acme.example.", "Leave out the trailing dot."],
    ["acme", "A host name of two labels or more, such as login.acme.example."],
  ])("refuses “%s” before Clavia sees it", async (domain, message) => {
    const create = vi.fn(async () => DOMAIN);
    context.customDomains = { create };

    const state = await addCustomDomain(IDLE, form(domain));

    expect(state).toMatchObject({ status: "error", fields: { domain: message } });
    expect(create).not.toHaveBeenCalled();
  });

  it("says Clavia's refusal as Clavia words it: custom domains off, or the domain another tenant's", async () => {
    context.customDomains = { create: conflict("Custom domains are off on this server.") };

    expect(await addCustomDomain(IDLE, form("login.acme.example"))).toMatchObject({
      status: "error",
      message: "Custom domains are off on this server.",
    });
    expect(navigation.redirected).toEqual([]);
  });

  it("says a twenty-first is refused, and what to do", async () => {
    context.customDomains = { create: conflict("A tenant holds at most 20 custom domains.") };

    expect(await addCustomDomain(IDLE, form("login.acme.example"))).toMatchObject({
      status: "error",
      message: "A tenant has 20 custom domains at most. Delete one it no longer uses, then add this one.",
    });
  });
});

describe("verifying a custom domain", () => {
  it("asks Clavia to look for the record now, and says the domain serves once found", async () => {
    const verify = vi.fn(async () => ({ ...DOMAIN, status: "verified" as const }));
    context.customDomains = { verify };

    const state = await verifyCustomDomain(ID);

    expect(verify).toHaveBeenCalledWith(ID);
    expect(state).toMatchObject({
      status: "success",
      message: "login.acme-reports.example is verified: it serves the tenant.",
    });
    expect(navigation.refreshed).toBe(1);
  });

  it("says a record not found in words that say what to check, and that DNS takes a while", async () => {
    context.customDomains = {
      verify: conflict("No TXT record at the name this domain gave holds its challenge: publish it, then ask again."),
    };

    expect(await verifyCustomDomain(ID)).toMatchObject({
      status: "error",
      message:
        "The TXT record was not found. Check its name and value; a record just published can take a while to be seen.",
    });
    expect(navigation.refreshed).toBe(0);
  });
});

describe("deleting a custom domain", () => {
  it("deletes it by id, then goes back to the list", async () => {
    const remove = vi.fn(async () => {});
    context.customDomains = { delete: remove };

    expect(await deleteCustomDomain(ID)).toMatchObject({ status: "success" });
    expect(remove).toHaveBeenCalledWith(ID);
    expect(navigation.redirected).toEqual(["/custom-domains"]);
  });
});
