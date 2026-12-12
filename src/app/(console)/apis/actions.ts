"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ClaimMapping } from "@/core/management/schemas";
import { ACCESS_TOKEN_FORMATS } from "@/core/access-token-format";
import { MFA_POLICIES } from "@/core/mfa-policy";
import { type ActionState, parse, perform } from "@/server/actions";
import { saveClaims } from "@/server/claims";

const createSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(200),
  identifier: z.url("An absolute URI, such as https://api.example/.").trim().max(2048),
  enforce_policies: z.boolean(),
  allow_skipping_consent: z.boolean(),
  access_token_format: z.enum(ACCESS_TOKEN_FORMATS, "Choose how its tokens are issued."),
  user_access: z.enum(["all", "granted"], "Choose which applications may act for people on it."),
});

export async function createApi(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(createSchema, {
    name: form.get("name"),
    identifier: form.get("identifier"),
    enforce_policies: form.get("enforce_policies") === "on",
    allow_skipping_consent: form.get("allow_skipping_consent") === "on",
    access_token_format: form.get("access_token_format"),
    user_access: form.get("user_access") ?? "all",
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  let created: string | undefined;
  const state = await perform(async ({ api }) => {
    created = (await api.resourceServers.create({ ...parsed.data, permissions: [] })).id;

    return `Created ${parsed.data.name}.`;
  });
  if (created !== undefined) {
    redirect(`/apis/${created}/permissions` as Route);
  }

  return state;
}

const settingsSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(200),
  enforce_policies: z.boolean().optional(),
  allow_skipping_consent: z.boolean().optional(),
  allow_openly_registered_clients: z.boolean().optional(),
  access_token_format: z.enum(ACCESS_TOKEN_FORMATS, "Choose how its tokens are issued."),
  mfa_policy: z.enum(MFA_POLICIES, "Choose how strong a sign-in must be."),
});

export async function updateApi(apiId: string, system: boolean, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(settingsSchema, {
    name: form.get("name"),
    // A system API's policies are the server's: they are not sent at all.
    enforce_policies: system ? undefined : form.get("enforce_policies") === "on",
    allow_skipping_consent: system ? undefined : form.get("allow_skipping_consent") === "on",
    // Never on a system API: Clavia refuses it (409).
    allow_openly_registered_clients: system ? undefined : form.get("allow_openly_registered_clients") === "on",
    // A system API's too: it is how the operator's own token becomes one they can read.
    access_token_format: form.get("access_token_format"),
    mfa_policy: form.get("mfa_policy"),
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.resourceServers.update(apiId, parsed.data);
    refresh();

    return "Settings saved.";
  });
}

const permissionsSchema = z
  .array(
    z.object({
      value: z
        .string()
        .trim()
        .min(1, "Every permission needs a value.")
        .max(280)
        .regex(/^[\x21\x23-\x5B\x5D-\x7E]+$/, "A permission is one word of visible characters, such as read:items."),
      description: z.string().trim().max(500),
    }),
  )
  .max(200)
  .refine((permissions) => new Set(permissions.map((permission) => permission.value)).size === permissions.length, {
    message: "Each value appears once.",
  });

export async function savePermissions(
  apiId: string,
  permissions: { value: string; description: string }[],
): Promise<ActionState> {
  const parsed = parse(permissionsSchema, permissions);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.resourceServers.update(apiId, { permissions: parsed.data });
    refresh();

    return "Permissions saved.";
  });
}

/** Replace the API's custom claims with the editor's rows. */
export async function saveApiClaims(apiId: string, drafts: unknown): Promise<ActionState> {
  return saveClaims(drafts, false, (api, claims) =>
    api.resourceServers.update(apiId, { claims: claims as ClaimMapping[] }),
  );
}

export async function deleteApi(apiId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.resourceServers.delete(apiId);

    return "API deleted.";
  });
  if (state.status === "success") {
    redirect("/apis");
  }

  return state;
}
