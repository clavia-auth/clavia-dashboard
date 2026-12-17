import type { CurrentSession } from "@clavia-auth/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ManagementError } from "@/core/management/errors";
import type { BrandingApi } from "@/core/management/management-api";
import type { Branding } from "@/core/management/schemas";
import { Operator } from "@/core/operator";

const navigation = vi.hoisted(() => ({ refreshed: 0 }));
const context = vi.hoisted(() => ({ branding: {} as Partial<BrandingApi> }));

vi.mock("next/navigation", () => ({ redirect: () => {}, unstable_rethrow: () => {} }));
vi.mock("next/cache", () => ({
  refresh: () => {
    navigation.refreshed++;
  },
}));
vi.mock("@/server/operator", () => ({
  signedIn: async () => ({
    operator: Operator.of({
      person: { sub: "operator-1", name: null, email: null, email_verified: null, picture: null },
      scopes: ["read:branding", "update:branding"],
      data: null,
    } satisfies CurrentSession),
    api: context,
    signedInAt: 0,
    amr: [],
  }),
  stepUp: async () => {},
}));

const { removeStylesheet, saveLook, saveStylesheet } = await import("@/app/(console)/branding/actions");

const IDLE = { status: "idle" } as const;
const LOOK: Branding = {
  display_name: "Acme",
  accent_color: "#0f766e",
  page_background: { light: "#f7f4ee", dark: null },
  logo_version: null,
  css_version: null,
};

function form(now: Record<string, string>, before: Record<string, string>, logo?: File): FormData {
  const data = new FormData();
  const fields = ["display_name", "accent_color", "page_background.light", "page_background.dark"];
  for (const field of fields) {
    data.set(field, now[field] ?? "");
    data.set(`before_${field}`, before[field] ?? "");
  }
  if (logo !== undefined) data.set("logo", logo);

  return data;
}

const saved = { display_name: "Acme", accent_color: "#0f766e", "page_background.light": "#f7f4ee" };

beforeEach(() => {
  navigation.refreshed = 0;
  context.branding = {};
});

describe("saving the look", () => {
  it("sends only what changed, a scheme of the background on its own, an emptied value as null", async () => {
    const update = vi.fn(async () => LOOK);
    context.branding = { update };

    const state = await saveLook(IDLE, form({ ...saved, display_name: "", "page_background.dark": "#101820" }, saved));

    expect(update).toHaveBeenCalledWith({ display_name: null, page_background: { dark: "#101820" } });
    expect(state).toMatchObject({ status: "success", message: "Look saved." });
    expect(navigation.refreshed).toBe(1);
  });

  it("uploads a logo chosen, alone when nothing else changed", async () => {
    const update = vi.fn(async () => LOOK);
    const setLogo = vi.fn(async () => {});
    context.branding = { update, setLogo };

    const state = await saveLook(
      IDLE,
      form(saved, saved, new File([new Uint8Array([137, 80])], "logo.png", { type: "image/png" })),
    );

    expect(update).not.toHaveBeenCalled();
    expect(setLogo).toHaveBeenCalledWith({ type: "image/png", bytes: expect.any(ArrayBuffer) });
    expect(state).toMatchObject({ status: "success", message: "Logo saved." });
  });

  it("refuses a colour that is none, an SVG, and nothing changed, before Clavia sees them", async () => {
    const update = vi.fn(async () => LOOK);
    context.branding = { update };

    const colour = await saveLook(IDLE, form({ ...saved, accent_color: "teal" }, saved));
    const svg = await saveLook(IDLE, form(saved, saved, new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" })));
    const nothing = await saveLook(IDLE, form(saved, saved));

    expect(colour).toMatchObject({ fields: { accent_color: "A colour is # and six hexadecimal digits." } });
    expect(svg).toMatchObject({ fields: { logo: "A logo is a PNG, JPEG or WebP image." } });
    expect(nothing).toMatchObject({ status: "error", message: "Nothing changed." });
    expect(update).not.toHaveBeenCalled();
  });

  it("says Clavia's refusal of a background at its scheme", async () => {
    context.branding = {
      update: async () => {
        throw new ManagementError("invalid", "The request is refused.", [
          {
            pointer: "/page_background/light",
            parameter: null,
            detail: "A light page background keeps the pages' dark text readable.",
          },
        ]);
      },
    };

    const state = await saveLook(IDLE, form({ ...saved, "page_background.light": "#777777" }, saved));

    expect(state).toMatchObject({
      status: "error",
      fields: { "page_background/light": "A light page background keeps the pages' dark text readable." },
    });
  });
});

describe("the stylesheet", () => {
  it("is sent as typed, and Clavia's copy is what the page then shows", async () => {
    const setCss = vi.fn(async () => ({ css: ".clavia-card {\n\tborder-radius: 4px;\n}", version: "v2" }));
    context.branding = { setCss };

    const state = await saveStylesheet(".clavia-card { border-radius: 4px; }");

    expect(setCss).toHaveBeenCalledWith(".clavia-card { border-radius: 4px; }");
    expect(state).toMatchObject({ status: "success", message: "Stylesheet saved, as Clavia keeps it." });
    expect(navigation.refreshed).toBe(1);
  });

  it("lists every fault Clavia refused, each at its line when Clavia names one", async () => {
    context.branding = {
      setCss: async () => {
        throw new ManagementError("invalid", "The request is refused.", [
          { pointer: "/css", parameter: null, detail: "This at-rule is not allowed.", line: 2 },
          { pointer: "/css", parameter: null, detail: "It holds a backslash." },
        ]);
      },
    };

    const state = await saveStylesheet("a { color: red; }\n@import url(x);");

    expect(state).toMatchObject({
      status: "error",
      message: "Clavia refused 2 things in it.",
      problems: [
        { line: 2, column: null, message: "This at-rule is not allowed." },
        { line: null, column: null, message: "It holds a backslash." },
      ],
    });
  });

  it("is removed whole", async () => {
    const removeCss = vi.fn(async () => {});
    context.branding = { removeCss };

    expect(await removeStylesheet()).toMatchObject({ status: "success" });
    expect(removeCss).toHaveBeenCalled();
  });
});
