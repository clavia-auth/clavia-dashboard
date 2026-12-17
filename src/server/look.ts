import "server-only";

import { z } from "zod";

import { ACCENT_COLOR, LOGO_MAX_BYTES, LOGO_TYPES } from "@/core/branding";
import type { ClientLogo } from "@/core/management/management-api";
import type { BrandingUpdate } from "@/core/management/schemas";

import type { ActionState } from "./action-state";
import { parse } from "./actions";

/** A colour field: empty for the level below's (null), else `#` and six hexadecimal digits, kept in lower case. */
const colour = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value.toLowerCase()))
  .refine((value) => value === null || ACCENT_COLOR.test(value), "A colour is # and six hexadecimal digits.");

/** A display name: empty for none (null), else one line of 255 characters at most. */
const displayName = z
  .string()
  .trim()
  .max(255, "At most 255 characters.")
  .refine((name) => !/\p{Cc}/u.test(name), "One line, without control characters.")
  .transform((name) => (name === "" ? null : name));

const COLOURS = ["accent_color", "page_background.light", "page_background.dark"] as const;

/** What a look form asks Clavia for: the values that changed, and the logo chosen. */
export type LookChange = Readonly<{ update: BrandingUpdate; changed: boolean; logo: ClientLogo | null }>;

/**
 * A look form, read as Clavia takes it (a tenant's, or an organization's without a name): the values that changed from
 * what the page showed (its `before_…` fields), each emptied one as null, a background's scheme on its own, and the logo
 * chosen. What the browser says a file is only spares a round trip: Clavia reads what it is from its content.
 */
export async function readLook(
  form: FormData,
  { named }: { named: boolean },
): Promise<{ ok: true; look: LookChange } | { ok: false; state: ActionState }> {
  const fields = named ? (["display_name", ...COLOURS] as const) : COLOURS;
  const schema = z.object({
    ...(named ? { display_name: displayName } : {}),
    accent_color: colour,
    "page_background.light": colour,
    "page_background.dark": colour,
  });
  const read = (prefix: string) =>
    Object.fromEntries(fields.map((field) => [field, form.get(`${prefix}${field}`) ?? ""]));
  const now = parse(schema, read(""));
  if (!now.ok) {
    return now;
  }
  const values = now.data as Record<string, string | null>;
  const before = schema.safeParse(read("before_"));
  const was = before.success ? (before.data as Record<string, string | null>) : null;
  const changed = fields.filter((field) => was === null || was[field] !== values[field]);
  const update: BrandingUpdate = {};
  if (changed.includes("display_name")) update.display_name = values.display_name ?? null;
  if (changed.includes("accent_color")) update.accent_color = values.accent_color ?? null;
  const schemes = (["light", "dark"] as const).filter((scheme) => changed.includes(`page_background.${scheme}`));
  if (schemes.length > 0) {
    update.page_background = Object.fromEntries(
      schemes.map((scheme) => [scheme, values[`page_background.${scheme}`] ?? null]),
    );
  }

  const file = form.get("logo");
  const chosen = file instanceof File && file.size > 0 ? file : null;
  if (chosen !== null && !(LOGO_TYPES as readonly string[]).includes(chosen.type)) {
    return { ok: false, state: refused("logo", "A logo is a PNG, JPEG or WebP image.") };
  }
  if (chosen !== null && chosen.size > LOGO_MAX_BYTES) {
    return { ok: false, state: refused("logo", "A logo is at most 256 KiB.") };
  }
  if (changed.length === 0 && chosen === null) {
    return { ok: false, state: refused(fields[0], "Nothing changed.") };
  }
  const logo = chosen === null ? null : { type: chosen.type, bytes: await chosen.arrayBuffer() };

  return { ok: true, look: { update, changed: changed.length > 0, logo } };
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
