"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { isManagementError } from "@/core/management/errors";
import { type ActionState, parse, perform } from "@/server/actions";
import { readLook } from "@/server/look";

/**
 * The tenant's look, saved with one button: the values that changed from what the page showed, each cleared when
 * emptied, and the logo when one was chosen. Clavia refuses a page background its pages' text would not read on, at
 * `page_background/light` or `/dark`.
 */
export async function saveLook(_: ActionState, form: FormData): Promise<ActionState> {
  const read = await readLook(form, { named: true });
  if (!read.ok) {
    return read.state;
  }
  const { update, changed, logo } = read.look;

  return perform(async ({ api }) => {
    if (changed) {
      await api.branding.update(update);
    }
    if (logo !== null) {
      await api.branding.setLogo(logo);
    }
    refresh();

    return logo !== null && !changed ? "Logo saved." : "Look saved.";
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
