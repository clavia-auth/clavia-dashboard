"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { ACCENT_COLOR, LOGO_MAX_BYTES, LOGO_TYPES } from "@/core/branding";
import { isManagementError } from "@/core/management/errors";
import type { BrandingUpdate } from "@/core/management/schemas";
import { type ActionState, parse, perform } from "@/server/actions";

/** A colour field: empty for Clavia's own (null), else `#` and six hexadecimal digits, kept in lower case. */
const colour = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .refine((value) => value === null || ACCENT_COLOR.test(value), "A colour is # and six hexadecimal digits.");

/** The display name: empty for none (null), else one line of 255 characters at most. */
const displayName = z
  .string()
  .trim()
  .max(255, "At most 255 characters.")
  .refine((name) => !/\p{Cc}/u.test(name), "One line, without control characters.")
  .transform((name) => (name === "" ? null : name));

const LOOK_FIELDS = ["display_name", "accent_color", "page_background.light", "page_background.dark"] as const;

const lookSchema = z.object({
  display_name: displayName,
  accent_color: colour,
  "page_background.light": colour,
  "page_background.dark": colour,
});

/**
 * The tenant's look, saved with one button: the values that changed from what the page showed (`before_…` fields),
 * each cleared when emptied, and the logo when one was chosen. Clavia refuses a page background its pages' text would
 * not read on, at `page_background/light` or `/dark`; what the browser says a file is only spares a round trip.
 */
export async function saveLook(_: ActionState, form: FormData): Promise<ActionState> {
  const read = (prefix: string) =>
    Object.fromEntries(LOOK_FIELDS.map((field) => [field, form.get(`${prefix}${field}`) ?? ""]));
  const now = parse(lookSchema, read(""));
  if (!now.ok) {
    return now.state;
  }
  const before = lookSchema.safeParse(read("before_"));
  const was = before.success ? before.data : null;
  const changed = LOOK_FIELDS.filter((field) => was === null || was[field] !== now.data[field]);
  const update: BrandingUpdate = {};
  if (changed.includes("display_name")) update.display_name = now.data.display_name;
  if (changed.includes("accent_color")) update.accent_color = now.data.accent_color;
  if (changed.includes("page_background.light") || changed.includes("page_background.dark")) {
    update.page_background = {
      ...(changed.includes("page_background.light") ? { light: now.data["page_background.light"] } : {}),
      ...(changed.includes("page_background.dark") ? { dark: now.data["page_background.dark"] } : {}),
    };
  }
  const file = form.get("logo");
  const logo = file instanceof File && file.size > 0 ? file : null;
  if (logo !== null && !(LOGO_TYPES as readonly string[]).includes(logo.type)) {
    return refused("logo", "A logo is a PNG, JPEG or WebP image.");
  }
  if (logo !== null && logo.size > LOGO_MAX_BYTES) {
    return refused("logo", "A logo is at most 256 KiB.");
  }
  if (changed.length === 0 && logo === null) {
    return refused("display_name", "Nothing changed.");
  }
  const bytes = logo === null ? null : await logo.arrayBuffer();

  return perform(async ({ api }) => {
    if (changed.length > 0) {
      await api.branding.update(update);
    }
    if (logo !== null && bytes !== null) {
      await api.branding.setLogo({ type: logo.type, bytes });
    }
    refresh();

    return logo !== null && changed.length === 0 ? "Logo saved." : "Look saved.";
  });
}

/** The pages show Clavia's logo again, or the application's where it has one. */
export async function removeLogo(): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.branding.removeLogo();
    refresh();

    return "The pages show Clavia's logo again.";
  });
}

/** One fault of a stylesheet Clavia refused: its line, counted from 1, where Clavia says it. */
export type StylesheetProblem = Readonly<{ line: number | null; column: null; message: string }>;

export type StylesheetState = ActionState & { readonly problems?: readonly StylesheetProblem[] };

/** Clavia keeps 32 KiB at most; the field refuses far more before it is sent. */
const stylesheet = z.string().max(64 * 1024, "That is far over the 32 KiB Clavia keeps.");

/**
 * Set the tenant's stylesheet. Clavia parses it, holds it to its allowlist and keeps it as its parse writes it out, which
 * the page then shows; a refusal lists every fault, each at its line, which the editor marks.
 */
export async function saveStylesheet(css: string): Promise<StylesheetState> {
  const parsed = parse(z.object({ css: stylesheet }), { css });
  if (!parsed.ok) {
    return parsed.state;
  }
  let problems: StylesheetProblem[] | undefined;
  const state = await perform(async ({ api }) => {
    try {
      await api.branding.setCss(parsed.data.css);
    } catch (error) {
      if (isManagementError(error, "invalid")) {
        problems = error.fields
          .filter((field) => field.pointer === "/css")
          .map((field) => ({ line: field.line ?? null, column: null, message: field.detail }));
      }
      throw error;
    }
    refresh();

    return "Stylesheet saved, as Clavia keeps it.";
  });

  if (state.status !== "error" || problems === undefined || problems.length === 0) {
    return state;
  }

  return {
    ...state,
    message:
      problems.length === 1 ? "Clavia refused one thing in it." : `Clavia refused ${problems.length} things in it.`,
    problems,
  };
}

/** The pages go without a stylesheet of the tenant's own. */
export async function removeStylesheet(): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.branding.removeCss();
    refresh();

    return "The pages go without your stylesheet.";
  });
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
