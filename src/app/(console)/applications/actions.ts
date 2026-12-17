"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { changedMeanwhile } from "@/core/changed-meanwhile";
import type { GrantType } from "@/core/management/schemas";
import { MFA_POLICIES } from "@/core/mfa-policy";
import { type ActionState, parse, perform } from "@/server/actions";

import { GRANTS, KIND_NAMES, KINDS } from "./kinds";
import { site } from "@/server/site";

/** A created or rotated application's credentials, handed to the form once: its name, its ID and its secret. */
export type CredentialsState = ActionState & {
  readonly credentials?: { clientId: string; name: string; secret: string | null };
};

const lines = z
  .string()
  .transform((value) =>
    value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== ""),
  )
  .pipe(z.array(z.url("Each line must be a URL.")).max(20, "At most 20."));

/** Clavia's own bound on a name (120 bytes): a longer one is refused before it is sent. */
const name = z
  .string()
  .trim()
  .min(1, "Give it a name.")
  .refine((value) => new TextEncoder().encode(value).length <= 120, "At most 120 bytes.");

const createSchema = z.object({
  name,
  kind: z.enum(KIND_NAMES, "Choose what kind of application it is."),
  redirect_uris: lines,
  is_first_party: z.boolean(),
});

/**
 * Register an application from one of the kinds. One that has nothing to show once (a public one) opens at once; a
 * confidential one's secret comes back to the form, to be shown once, then the form opens it.
 */
export async function createApplication(_: CredentialsState, form: FormData): Promise<CredentialsState> {
  const parsed = parse(createSchema, {
    name: form.get("name") ?? "",
    kind: form.get("kind"),
    redirect_uris: form.get("redirect_uris") ?? "",
    is_first_party: form.get("is_first_party") === "on",
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { kind, redirect_uris, is_first_party } = parsed.data;
  const preset = KINDS[kind];
  const grants: readonly GrantType[] = preset.grants;
  let credentials: { clientId: string; name: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const created = await api.clients.create({
      name: parsed.data.name,
      client_type: preset.type,
      token_endpoint_auth_method: preset.authMethod,
      grant_types: [...grants],
      response_types: grants.includes("authorization_code") ? ["code"] : [],
      redirect_uris: preset.redirects ? redirect_uris : [],
      is_first_party,
    });
    credentials = { clientId: created.client_id, name: created.name, secret: created.client_secret };

    return `Created ${created.name}.`;
  });
  if (credentials !== undefined && credentials.secret === null) {
    // Nothing to show once: go straight to it.
    redirect(`/applications/${encodeURIComponent(credentials.clientId)}` as Route);
  }

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

/**
 * The settings an operator changes on the Settings tab, each optional: the tab sends only what changed, and Clavia
 * (a PATCH) keeps the rest. Clavia decides whether the whole still makes sense (a code flow needs a redirect URI, a
 * refresh token needs a person's grant…) and its refusal points at the field.
 */
const settingsSchema = z
  .strictObject({
    name,
    token_endpoint_auth_method: z.enum(["client_secret_basic", "client_secret_post"]),
    redirect_uris: z.array(z.url("Each line must be a URL.")).max(20, "At most 20."),
    post_logout_redirect_uris: z.array(z.url("Each line must be a URL.")).max(20, "At most 20."),
    grant_types: z.array(z.enum(GRANTS)),
    backchannel_logout_uri: z.url("Enter an https URL.").nullable(),
    backchannel_logout_session_required: z.boolean(),
    require_pkce: z.boolean(),
    mfa_policy: z.enum(MFA_POLICIES, "Choose how strong a sign-in must be."),
    dpop_bound_access_tokens: z.boolean(),
    require_pushed_authorization_requests: z.boolean(),
    organization_usage: z.enum(["deny", "allow", "require"], "Choose whether its requests name an organization."),
  })
  .partial();

/**
 * Save the Settings tab's changes, as one change. The dashboard sends no DPoP proofs: requiring them of its own
 * application would lock every operator out, so that is refused here whatever the page sent.
 */
export async function saveApplicationSettings(clientId: string, changes: unknown): Promise<ActionState> {
  const parsed = parse(settingsSchema, changes);
  if (!parsed.ok) {
    return parsed.state;
  }
  const settings = parsed.data;
  if (clientId === (await site()).clientId && settings.dpop_bound_access_tokens === true) {
    return refused(
      "dpop_bound_access_tokens",
      "This is the dashboard's own application. It sends no DPoP proofs, so requiring them would lock every operator out.",
    );
  }

  return perform(
    async ({ api }) => {
      await api.clients.update(clientId, {
        ...settings,
        // The code response type goes with the code grant: one issues what the other redeems.
        ...(settings.grant_types !== undefined
          ? { response_types: settings.grant_types.includes("authorization_code") ? ["code"] : [] }
          : {}),
      });
      refresh();

      return "Settings saved.";
    },
    { changed: changedMeanwhile("application") },
  );
}

/** A new client secret, shown once; the old one stops working at once. */
export async function rotateSecret(clientId: string): Promise<CredentialsState> {
  let credentials: { clientId: string; name: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const rotated = await api.clients.rotateSecret(clientId);
    credentials = { clientId: rotated.client_id, name: rotated.name, secret: rotated.client_secret };

    return "Secret rotated. The old one no longer works.";
  });

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

export async function deleteApplication(clientId: string): Promise<ActionState> {
  const state = await perform(async ({ api }) => {
    await api.clients.delete(clientId);

    return "Application deleted.";
  });
  if (state.status === "success") {
    redirect("/applications");
  }

  return state;
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
