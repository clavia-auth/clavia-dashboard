"use server";

import type { Route } from "next";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ApplicationClaimMapping, GrantType } from "@/core/management/schemas";
import { ACCENT_COLOR, LOGO_MAX_BYTES, LOGO_TYPES } from "@/core/branding";
import {
  readPastedKeys,
  REQUEST_OBJECT_ALGORITHMS,
  REQUEST_OBJECT_CONTENT_ENCRYPTIONS,
  REQUEST_OBJECT_ENCRYPTION_ALGORITHMS,
} from "@/core/client-keys";
import { MFA_POLICIES } from "@/core/mfa-policy";
import { type ActionState, parse, perform } from "@/server/actions";
import { saveClaims } from "@/server/claims";
import { config } from "@/server/config";

import { KINDS } from "./kinds";

/** A created or rotated application's credentials, handed to the form once. */
export type CredentialsState = ActionState & { readonly credentials?: { clientId: string; secret: string | null } };

const lines = z
  .string()
  .transform((value) =>
    value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== ""),
  )
  .pipe(z.array(z.url("Each line must be a URL.")).max(20, "At most 20."));

const createSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(200),
  kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS, ...(keyof typeof KINDS)[]]),
  redirect_uris: lines,
  is_first_party: z.boolean(),
});

export async function createApplication(_: CredentialsState, form: FormData): Promise<CredentialsState> {
  const parsed = parse(createSchema, {
    name: form.get("name"),
    kind: form.get("kind"),
    redirect_uris: form.get("redirect_uris") ?? "",
    is_first_party: form.get("is_first_party") === "on",
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const { name, kind, redirect_uris, is_first_party } = parsed.data;
  const preset = KINDS[kind];
  const grants: readonly GrantType[] = preset.grants;
  let credentials: { clientId: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const created = await api.clients.create({
      name,
      client_type: preset.type,
      token_endpoint_auth_method: preset.authMethod,
      grant_types: [...grants],
      response_types: grants.includes("authorization_code") ? ["code"] : [],
      redirect_uris: preset.redirects ? redirect_uris : [],
      is_first_party,
    });
    credentials = { clientId: created.client_id, secret: created.client_secret };

    return `Created ${name}.`;
  });
  if (credentials !== undefined && credentials.secret === null) {
    // Nothing to show once: go straight to it.
    redirect(`/applications/${credentials.clientId}` as Route);
  }

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

const GRANTS = [
  "authorization_code",
  "refresh_token",
  "client_credentials",
  "urn:ietf:params:oauth:grant-type:device_code",
] as const satisfies readonly GrantType[];

const settingsSchema = z.object({
  name: z.string().trim().min(1, "Give it a name.").max(200),
  token_endpoint_auth_method: z.enum(["none", "client_secret_basic", "client_secret_post"]).optional(),
  redirect_uris: lines,
  post_logout_redirect_uris: lines,
  grant_types: z.array(z.enum(GRANTS)),
  backchannel_logout_uri: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value))
    .pipe(z.url("Enter an https URL.").nullable()),
  backchannel_logout_session_required: z.boolean(),
  require_pkce: z.boolean().optional(),
  mfa_policy: z.enum(MFA_POLICIES, "Choose how strong a sign-in must be."),
  dpop_bound_access_tokens: z.boolean().optional(),
  require_pushed_authorization_requests: z.boolean().optional(),
});

export async function updateApplication(
  clientId: string,
  confidential: boolean,
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = parse(settingsSchema, {
    name: form.get("name"),
    token_endpoint_auth_method: confidential ? form.get("token_endpoint_auth_method") : undefined,
    redirect_uris: form.get("redirect_uris") ?? "",
    post_logout_redirect_uris: form.get("post_logout_redirect_uris") ?? "",
    grant_types: form.getAll("grant_types"),
    backchannel_logout_uri: form.get("backchannel_logout_uri") ?? "",
    backchannel_logout_session_required: form.get("backchannel_logout_session_required") === "on",
    require_pkce: confidential ? form.get("require_pkce") === "on" : undefined,
    mfa_policy: form.get("mfa_policy"),
    // The dashboard sends no DPoP proofs: requiring them of its own application would lock every
    // operator out, so that switch is never sent, whatever the form says.
    dpop_bound_access_tokens:
      clientId === config().clientId ? undefined : form.get("dpop_bound_access_tokens") === "on",
    // Only an application signing people in reaches the authorization endpoint, and only its form shows the switch:
    // without the code grant, the setting is left as it is.
    require_pushed_authorization_requests: form.getAll("grant_types").includes("authorization_code")
      ? form.get("require_pushed_authorization_requests") === "on"
      : undefined,
  });
  if (!parsed.ok) {
    return parsed.state;
  }
  const settings = parsed.data;

  return perform(async ({ api }) => {
    await api.clients.update(clientId, {
      ...settings,
      response_types: settings.grant_types.includes("authorization_code") ? ["code"] : [],
    });
    refresh();

    return "Settings saved.";
  });
}

export async function rotateSecret(clientId: string): Promise<CredentialsState> {
  let credentials: { clientId: string; secret: string | null } | undefined;
  const state = await perform(async ({ api }) => {
    const rotated = await api.clients.rotateSecret(clientId);
    credentials = { clientId: rotated.client_id, secret: rotated.client_secret };

    return "Secret rotated. The old one no longer works.";
  });

  return { ...state, ...(credentials !== undefined ? { credentials } : {}) };
}

export async function replaceConnections(clientId: string, connections: string[]): Promise<ActionState> {
  const parsed = parse(z.array(z.string().min(1).max(64)).max(100), connections);
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.replaceConnections(clientId, parsed.data);
    refresh();

    return "Connections saved.";
  });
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

/** Replace the application's custom claims with the editor's rows. */
export async function saveApplicationClaims(clientId: string, drafts: unknown): Promise<ActionState> {
  return saveClaims(drafts, true, (api, claims) =>
    api.clients.update(clientId, { claims: claims as ApplicationClaimMapping[] }),
  );
}

const accentSchema = z.object({
  accent_color: z
    .string()
    .trim()
    .transform((value) => (value === "" ? null : value.toLowerCase()))
    .refine((value) => value === null || ACCENT_COLOR.test(value), "A colour is # and six hexadecimal digits."),
});

/** The application's colour on its sign-in pages; an empty one gives them Clavia's back. */
export async function saveAccentColor(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(accentSchema, { accent_color: form.get("accent_color") ?? "" });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, { accent_color: parsed.data.accent_color });
    refresh();

    return parsed.data.accent_color === null ? "Its pages use Clavia's colour again." : "Colour saved.";
  });
}

/**
 * The application's logo, uploaded as it is. What the browser says the file is only spares a round trip:
 * Clavia reads what it is from its content, and its refusal is the one shown.
 */
export async function uploadLogo(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    return refused("logo", "Choose an image.");
  }
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) {
    return refused("logo", "A logo is a PNG, JPEG or WebP image.");
  }
  if (file.size > LOGO_MAX_BYTES) {
    return refused("logo", "A logo is at most 256 KiB.");
  }
  const bytes = await file.arrayBuffer();

  return perform(async ({ api }) => {
    await api.clients.setLogo(clientId, { type: file.type, bytes });
    refresh();

    return "Logo saved.";
  });
}

export async function removeLogo(clientId: string): Promise<ActionState> {
  return perform(async ({ api }) => {
    await api.clients.removeLogo(clientId);
    refresh();

    return "Its pages show Clavia's logo again.";
  });
}

/**
 * Where the application's public keys are (Clavia's signed authorization requests): registered here (`jwks`),
 * published at a URL (`jwks_uri`), or none. Setting one removes the other, as Clavia does. A pasted private
 * key is refused before anything is sent.
 */
export async function saveKeys(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const source = form.get("source");
  if (source === "none") {
    return perform(async ({ api }) => {
      await api.clients.update(clientId, { jwks: null, jwks_uri: null });
      refresh();

      return "Its keys are removed.";
    });
  }
  if (source === "url") {
    const url = String(form.get("jwks_uri") ?? "").trim();
    if (!/^https:\/\//.test(url)) {
      return refused("jwks_uri", "Enter the https URL where it publishes its keys.");
    }

    return perform(async ({ api }) => {
      await api.clients.update(clientId, { jwks_uri: url });
      refresh();

      return "Its keys are read from that URL now.";
    });
  }
  const pasted = readPastedKeys(String(form.get("jwks") ?? ""));
  if (!pasted.ok) {
    return refused("jwks", pasted.message);
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, { jwks: pasted.jwks });
    refresh();

    return pasted.jwks.keys.length === 1 ? "Key saved." : `${pasted.jwks.keys.length} keys saved.`;
  });
}

const signedRequestsSchema = z.object({
  request_object_signing_alg: z
    .enum(["any", ...REQUEST_OBJECT_ALGORITHMS], "Choose an algorithm.")
    .transform((value) => (value === "any" ? null : value)),
  require_signed_request_object: z.boolean(),
});

/** The one algorithm its request objects use, and whether it may send any request unsigned. */
export async function saveSignedRequests(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(signedRequestsSchema, {
    request_object_signing_alg: form.get("request_object_signing_alg"),
    // The dashboard's own sign-in does not sign its requests: requiring it would lock every operator out.
    require_signed_request_object:
      clientId === config().clientId ? false : form.get("require_signed_request_object") === "on",
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, parsed.data);
    refresh();

    return parsed.data.require_signed_request_object
      ? "Saved. It must sign every authorization request now."
      : "Saved.";
  });
}

const requestEncryptionSchema = z
  .object({
    request_object_encryption_alg: z
      .enum(["any", ...REQUEST_OBJECT_ENCRYPTION_ALGORITHMS], "Choose an algorithm.")
      .transform((value) => (value === "any" ? null : value)),
    request_object_encryption_enc: z
      .enum(["default", ...REQUEST_OBJECT_CONTENT_ENCRYPTIONS], "Choose a content encryption.")
      .transform((value) => (value === "default" ? null : value)),
  })
  // OpenID Connect Dynamic Client Registration §2: a content encryption goes with an algorithm. Clavia refuses it too.
  .refine((value) => value.request_object_encryption_enc === null || value.request_object_encryption_alg !== null, {
    path: ["request_object_encryption_enc"],
    message: "Choose an algorithm first: a content encryption goes with one.",
  });

/** What it encrypts its requests with: Clavia then refuses an encrypted request made any other way. */
export async function saveRequestEncryption(clientId: string, _: ActionState, form: FormData): Promise<ActionState> {
  const parsed = parse(requestEncryptionSchema, {
    request_object_encryption_alg: form.get("request_object_encryption_alg"),
    // A disabled select sends nothing: no algorithm, so no content encryption either.
    request_object_encryption_enc: form.get("request_object_encryption_enc") ?? "default",
  });
  if (!parsed.ok) {
    return parsed.state;
  }

  return perform(async ({ api }) => {
    await api.clients.update(clientId, parsed.data);
    refresh();

    return parsed.data.request_object_encryption_alg === null
      ? "Saved. It may encrypt its requests any way Clavia accepts."
      : "Saved. An encrypted request made any other way is refused.";
  });
}

function refused(field: string, message: string): ActionState {
  return { status: "error", message, fields: { [field]: message }, at: Date.now() };
}
