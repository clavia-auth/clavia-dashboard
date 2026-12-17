import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CustomDomain, ManagementScope } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

import { buttonsNamed, settledMarkup } from "../support/settled";

// The pages render as Next renders them on the server, with the operator and the Management API replaced by doubles.
const signedIn = vi.hoisted(() => ({ scopes: [] as ManagementScope[], api: {} as Record<string, unknown> }));

vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: { can: (scope: ManagementScope) => signedIn.scopes.includes(scope) },
    api: signedIn.api,
  }),
}));
vi.mock("@/server/load", () => ({ find: <T,>(read: Promise<T>) => read, load: <T,>(read: Promise<T>) => read }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/custom-domains",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
// The actions are a "use server" module: their own tests run them; here they only have to exist.
vi.mock("@/app/(console)/custom-domains/actions", () => ({
  addCustomDomain: async () => IDLE,
  verifyCustomDomain: async () => IDLE,
  deleteCustomDomain: async () => IDLE,
}));

const { default: CustomDomainsPage } = await import("@/app/(console)/custom-domains/page");
const { CustomDomainsList } = await import("@/app/(console)/custom-domains/custom-domains-list");
const { default: CustomDomainPage } = await import("@/app/(console)/custom-domains/[customDomainId]/page");

const ID = "6b1f9d2e-4c3a-4e8b-9a7d-2f5e8c1b0a93";
const PENDING: CustomDomain = {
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
  created_at: "2026-12-16T10:00:00Z",
  verified_at: null,
  failing_since: null,
  lapsed_at: null,
};
const VERIFIED: CustomDomain = { ...PENDING, status: "verified", verified_at: "2026-12-16T10:12:00Z" };

// Verbatim keeps a hyphen with the character after it, in a span of its own: read as the text it shows.
const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replace(/<span class="cl-verbatim-keep">([^<]*)<\/span>/g, "$1")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

const ALL: ManagementScope[] = [
  "read:custom_domains",
  "create:custom_domains",
  "delete:custom_domains",
  "read:audit_events",
];
const params = Promise.resolve({ customDomainId: ID });

beforeEach(() => {
  signedIn.scopes = [...ALL];
  signedIn.api = { customDomains: { list: async () => [PENDING], get: async () => PENDING } };
});

describe("the custom domains list", () => {
  it("has its head with Add custom domain once, and the domains it streams", async () => {
    const markup = await settledMarkup(CustomDomainsPage());

    expect(markup).toContain('<h1 class="cl-head-title">Custom domains</h1>');
    expect(markup.match(/Add custom domain<\/button>/g)).toHaveLength(1);
    expect(markup).toContain("login.acme-reports.example");
  });

  it("offers no Add without create:custom_domains, and is restricted without read:custom_domains", async () => {
    signedIn.scopes = ["read:custom_domains"];
    expect(await settledMarkup(CustomDomainsPage())).not.toContain("Add custom domain");

    signedIn.scopes = [];
    expect(await html(CustomDomainsPage())).toContain("read:custom_domains");
  });

  it("lists each domain: its name and issuer, its state, when it was added, out of twenty", async () => {
    const failing = { ...VERIFIED, id: "d2", domain: "sso.acme.example", failing_since: "2026-12-15T00:00:00Z" };
    const markup = await html(<CustomDomainsList domains={[PENDING, failing]} canCreate now={Date.now()} />);

    expect(markup).toContain(`href="/custom-domains/${ID}"`);
    expect(markup).toContain("https://login.acme-reports.example");
    expect(markup).toContain("Pending");
    expect(markup).toContain("Record missing");
    expect(markup).toContain("2 of 20");
  });

  it("says what to do when there are none, pointing at the head's button rather than repeating it", async () => {
    const markup = await html(<CustomDomainsList domains={[]} canCreate now={Date.now()} />);
    expect(markup).toContain("No custom domains yet");
    expect(markup).not.toContain("<button");

    const readOnly = await html(<CustomDomainsList domains={[]} canCreate={false} now={Date.now()} />);
    expect(readOnly).toContain('<code class="cl-word">create:custom_domains</code>');
  });
});

describe("a custom domain's page", () => {
  it("shows a pending domain's records to publish, each copyable, with Verify and More", async () => {
    const markup = await html(CustomDomainPage({ params }));

    expect(markup).toContain('<span class="cl-head-kind">Custom domain</span>');
    expect(markup).toContain("Not serving yet");
    expect(markup).toContain("_clavia-challenge.login.acme-reports.example");
    expect(markup).toContain("clavia-domain-verification=Hq7Lr2Vx9Kc4Np8Zt3Wd6Fm1Bs5Gy0Ja");
    expect(markup).toContain("edge.example.com");
    expect(markup).toContain("Copy the TXT record's value");
    expect(buttonsNamed(markup, "Verify")).toBe(1);
    expect(markup).toContain('aria-haspopup="menu"');
    expect(markup).toContain(`/audit?target_type=custom_domain&amp;target_id=${ID}`);
  });

  it("offers no Verify for a verified domain whose record is found, and says nothing above it", async () => {
    signedIn.api = { customDomains: { get: async () => VERIFIED } };
    const markup = await html(CustomDomainPage({ params }));

    expect(markup).toContain("Verified");
    expect(buttonsNamed(markup, "Verify")).toBe(0);
    expect(markup).not.toContain('role="note"');
  });

  it("says when a domain whose record is missing stops serving, and offers Verify again", async () => {
    signedIn.api = { customDomains: { get: async () => ({ ...VERIFIED, failing_since: "2026-12-15T00:00:00Z" }) } };
    const markup = await html(CustomDomainPage({ params }));

    expect(markup).toContain("Its TXT record has been missing for");
    expect(markup).toContain("the domain stops serving");
    expect(buttonsNamed(markup, "Verify")).toBe(1);
  });

  it("says custom domains are off when the server names no CNAME target", async () => {
    signedIn.api = { customDomains: { get: async () => ({ ...PENDING, cname_target: null }) } };
    const markup = await html(CustomDomainPage({ params }));

    expect(markup).toContain("Custom domains are off on this server");
    expect(markup).not.toContain("<td>CNAME");
  });

  it("offers neither Verify nor More without their scopes", async () => {
    signedIn.scopes = ["read:custom_domains"];
    const markup = await html(CustomDomainPage({ params }));

    expect(buttonsNamed(markup, "Verify")).toBe(0);
    expect(markup).not.toContain('aria-haspopup="menu"');
    expect(markup).not.toContain("Open in the audit log");
  });
});
