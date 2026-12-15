"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { ACCENT_COLOR, LOGO_MAX_BYTES, LOGO_TYPES } from "@/core/branding";
import { changedMeanwhile } from "@/core/changed-meanwhile";
import { type ActionState, parse, perform } from "@/server/actions";

const accentSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .refine((value) => value === null || ACCENT_COLOR.test(value), "A colour is # and six hexadecimal digits.");

/**
 * The application's look on its sign-in pages, saved with one button: its colour, when it changed (empty gives the
 * pages Clavia's back), and its logo, when one was chosen. What the browser says the file is only spares a round
 * trip: Clavia reads what it is from its content, and its refusal is the one shown.
 */
export async function saveLook(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const accent = parse(z.object({ accent_color: accentSchema, before: accentSchema }), {
    accent_color: form.get("accent_color") ?? "",
    before: form.get("accent_before") ?? "",
  });
  if (!accent.ok) {
    return accent.state;
  }
  const colour = accent.data.accent_color !== accent.data.before;
  const file = form.get("logo");
  const logo = file instanceof File && file.size > 0 ? file : null;
  if (logo !== null && !(LOGO_TYPES as readonly string[]).includes(logo.type)) {
    return refused("logo", "A logo is a PNG, JPEG or WebP image.");
  }
  if (logo !== null && logo.size > LOGO_MAX_BYTES) {
    return refused("logo", "A logo is at most 256 KiB.");
  }
  if (!colour && logo === null) {
    return refused("accent_color", "Nothing changed: choose a colour or a logo first.");
  }
  const bytes = logo === null ? null : await logo.arrayBuffer();

  return perform(
    async ({ api }) => {
      if (colour) {
        await api.clients.update(clientId, { accent_color: accent.data.accent_color });
        refresh();
      }
      if (logo !== null && bytes !== null) {
        await api.clients.setLogo(clientId, { type: logo.type, bytes });
        refresh();
      }
      if (colour && logo !== null) return "Colour and logo saved.";
      if (logo !== null) return "Logo saved.";

      return accent.data.accent_color === null ? "Its pages use Clavia's colour again." : "Colour saved.";
    },
    { changed: changedMeanwhile("application") },
  );
}

/** Its pages show Clavia's logo again. */
export async function removeLogo(clientId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.clients.removeLogo(clientId);
    refresh();

    return "Its pages show Clavia's logo again.";
  });
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
