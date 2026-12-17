import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { Branding, ManagementScope } from "@/core/management/schemas";
import { IDLE } from "@/server/action-state";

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
  usePathname: () => "/branding",
  useRouter: () => ({ replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/(console)/branding/actions", () => ({
  saveLook: async () => IDLE,
  removeLogo: async () => IDLE,
  saveStylesheet: async () => IDLE,
  removeStylesheet: async () => IDLE,
}));

const { default: BrandingLayout } = await import("@/app/(console)/branding/layout");
const { default: BrandingPage } = await import("@/app/(console)/branding/page");
const { default: StylesheetPage } = await import("@/app/(console)/branding/stylesheet/page");

const LOOK: Branding = {
  display_name: "Acme",
  accent_color: "#0f766e",
  page_background: { light: "#f7f4ee", dark: null },
  logo_version: "3f1c2a9b8d7e6f50",
  css_version: null,
};

const html = async (element: React.ReactElement | Promise<React.ReactElement>) =>
  renderToStaticMarkup(await element)
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"');

beforeEach(() => {
  signedIn.scopes = ["read:branding", "update:branding"];
  signedIn.api = {
    branding: {
      get: async () => LOOK,
      css: async () => ({ css: ".clavia-card {\n\tborder-radius: 4px;\n}", version: "7d6c5b4a39281706" }),
    },
  };
});

describe("the Branding section", () => {
  it("has its two tabs, and is restricted without read:branding", async () => {
    const markup = await html(BrandingLayout({ children: null }));
    expect(markup).toContain('<h1 class="cl-head-title">Branding</h1>');
    expect(markup).toContain('href="/branding/stylesheet"');

    signedIn.scopes = [];
    expect(await html(BrandingLayout({ children: null }))).toContain("read:branding");
  });
});

describe("the look", () => {
  it("edits the name, the colour, each scheme's background and the logo, beside a card in each scheme", async () => {
    const markup = await html(BrandingPage());

    expect(markup).toContain('name="display_name"');
    expect(markup).toContain('value="#0f766e"');
    expect(markup).toContain('name="page_background.light"');
    expect(markup).toContain('name="page_background.dark"');
    expect(markup).toContain('src="/dashboard/branding/logo?v=3f1c2a9b8d7e6f50"');
    expect(markup).toContain('data-theme="light"');
    expect(markup).toContain('data-theme="dark"');
    expect(markup).toContain("background:#f7f4ee");
    expect(markup).toContain('<span class="cl-likeness-brand">Acme</span>');
    expect(markup).toContain("Save look");
  });

  it("says how the pages' text reads on a background, as Clavia judges it", async () => {
    const markup = await html(BrandingPage());

    expect(markup).toContain("The pages' text reads at 16.2:1 on it.");
  });

  it("is read only without update:branding", async () => {
    signedIn.scopes = ["read:branding"];
    const markup = await html(BrandingPage());

    expect(markup).not.toContain("Save look");
    expect(markup).not.toContain("Choose another logo…");
    expect(markup).toContain('<code class="cl-word">update:branding</code>');
  });
});

describe("the stylesheet", () => {
  it("shows it as Clavia keeps it, with Save and Remove, and what it may hold", async () => {
    const markup = await html(StylesheetPage());

    expect(markup).toContain("border-radius: 4px;");
    expect(markup).toContain("Save stylesheet");
    expect(markup).toContain("Remove the stylesheet…");
    expect(markup).toContain('href="https://clavia-auth.github.io/clavia/guides/branding.html"');
  });

  it("starts empty when there is none, with nothing to remove", async () => {
    signedIn.api = {
      branding: {
        css: async () => {
          throw new ManagementError("not_found", "No stylesheet.");
        },
      },
    };
    const markup = await html(StylesheetPage());

    expect(markup).not.toContain("Remove the stylesheet…");
    expect(markup).toContain("Save stylesheet");
  });
});
