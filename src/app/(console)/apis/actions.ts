"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { ACCESS_TOKEN_FORMATS } from "@/core/access-token-format";
import type { AccessAtStake } from "@/core/api-access";
import { MFA_POLICIES } from "@/core/mfa-policy";
import { type ActionState, parse, perform } from "@/server/actions";

import { accessAtStakeOf } from "./[apiId]/stake";

const apiId = z.string().min(1).max(64);

const createSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(200),
  identifier: z.url("An absolute URI, such as https://api.example/.").trim().max(2048),
  enforce_policies: z.boolean(),
  access_token_format: z.enum(ACCESS_TOKEN_FORMATS, "Choose how its tokens are issued."),
});

/**
 * Register an API, then lead to its Permissions tab: until it has some, its tokens carry nothing. Whether first-party
 * applications skip consent and which applications may act for people keep Clavia's defaults (they do; every one), and
 * are changed on its Settings and Access for people tabs.
 */
export async function createApi(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(createSchema, {
    name: form.get("name"),
    identifier: form.get("identifier"),
    enforce_policies: form.get("enforce_policies") === "on",
    access_token_format: form.get("access_token_format"),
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

/** What the Settings tab sends: only what changed, each as the Management API takes it. */
const settingsSchema = z
  .object({
    name: z.string().trim().min(1, "Give it a name.").max(200),
    enforce_policies: z.boolean(),
    allow_skipping_consent: z.boolean(),
    allow_openly_registered_clients: z.boolean(),
    access_token_format: z.enum(ACCESS_TOKEN_FORMATS, "Choose how its tokens are issued."),
    mfa_policy: z.enum(MFA_POLICIES, "Choose how strong a sign-in must be."),
  })
  .partial()
  .strict();

/**
 * Save the Settings tab's changes, and only them (a PATCH), so the audit trail names what changed. A system API's
 * policies are the server's: the tab never sends them, and Clavia refuses them (409) should anyone else.
 */
export async function saveApiSettings(id: string, changes: unknown): Promise<ActionState> {
  const parsed = parse(settingsSchema, changes);
  if (!parsed.ok) {
    return parsed.state;
  }
  const target = apiId.safeParse(id);
  if (!target.success) {
    return notAnApi();
  }

  return perform(async ({ api }) => {
    await api.resourceServers.update(target.data, parsed.data);
    refresh();

    return "Settings saved.";
  });
}

/**
 * Who loses access if the API is deleted, for its confirmation to say: read when the dialog opens, never with the page,
 * since it reads the API's roles and every application. Null, with Clavia's reason, when it could not be read.
 */
export async function accessAtStake(id: string): Promise<{ stake: AccessAtStake | null; message: string | null }> {
  const target = apiId.safeParse(id);
  if (!target.success) {
    return { stake: null, message: "Not an API." };
  }
  let stake: AccessAtStake | null = null;
  const state = await perform(async ({ api, operator }) => {
    stake = await accessAtStakeOf(api, operator, await api.resourceServers.get(target.data));

    return "";
  });

  return { stake, message: state.status === "error" ? state.message : null };
}

/** Delete the API, then go back to the list. Clavia refuses a system API (409). */
export async function deleteApi(id: string): Promise<ActionState> {
  const target = apiId.safeParse(id);
  if (!target.success) {
    return notAnApi();
  }
  const state = await perform(async ({ api }) => {
    await api.resourceServers.delete(target.data);

    return "API deleted.";
  });
  if (state.status === "success") {
    redirect("/apis");
  }

  return state;
}

function notAnApi(): ActionState {
  return { status: "error", message: "Not an API.", fields: {}, at: Date.now() };
}
